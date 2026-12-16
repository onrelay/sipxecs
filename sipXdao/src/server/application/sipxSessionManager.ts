import { AuthenticatedEntity, AuthenticationSessionId } from "@dao/authentication";
import { AllSessions, UniqueId } from "@dao/common";
import { DatabaseService, DatabaseServiceFactory } from "@dao/database";
import { SecurityService, SecurityServiceFactory } from "@dao/security";
import { AuthorizationService, AuthorizationServiceFactory, GenericAuthorizationManager } from "@dao/authorization";

export class SipxSessionManager {

    constructor(
        private readonly createDatabaseService: ( securityService: SecurityService ) => DatabaseService,
        private readonly createSecurityService: ( sessionId: AuthenticationSessionId ) => SecurityService,
        private readonly databaseServiceFactory: () => DatabaseServiceFactory,
        private readonly securityServiceFactory: () => SecurityServiceFactory,
        private readonly createAuthorizationService: () => AuthorizationService,
        private readonly authorizationServiceFactory: () => AuthorizationServiceFactory
    ) {}

    async addSession( clientSessionId: string, serverSessionId: AuthenticationSessionId = UniqueId.get(), expiresAt?: Date ): Promise<AuthenticationSessionId> {
        if( clientSessionId.length === 0 || clientSessionId === AllSessions ||
            this.clientSessionIds.has( clientSessionId ) || this.startingClientSessionIds.has( clientSessionId ) ) {
            throw new Error( "Invalid or duplicate client session ID" );
        }

        if( serverSessionId.length === 0 || serverSessionId === AllSessions ||
            this.sessions.has( serverSessionId ) || this.startingServerSessionIds.has( serverSessionId ) ) {
            throw new Error( "Invalid or duplicate server session ID" );
        }
        this.startingClientSessionIds.add( clientSessionId );
        this.startingServerSessionIds.add( serverSessionId );
        try {
            return await this.startSession( clientSessionId, serverSessionId, expiresAt );
        } finally {
            this.startingClientSessionIds.delete( clientSessionId );
            this.startingServerSessionIds.delete( serverSessionId );
        }
    }

    private async startSession( clientSessionId: string, serverSessionId: AuthenticationSessionId, expiresAt?: Date ): Promise<AuthenticationSessionId> {
        const securityService = this.createSecurityService( serverSessionId );
        const databaseService = this.createDatabaseService( securityService );
        const authorizationService = this.createAuthorizationService();
        const databaseServiceFactory = this.databaseServiceFactory();
        const securityServiceFactory = this.securityServiceFactory();
        const authorizationServiceFactory = this.authorizationServiceFactory();
        let databaseServiceAdded = false;
        let securityServiceAdded = false;
        let authorizationServiceAdded = false;
        try {
            await authorizationServiceFactory.add( serverSessionId, authorizationService );
            authorizationServiceAdded = true;
            await securityServiceFactory.add( serverSessionId, securityService );
            securityServiceAdded = true;
            await databaseServiceFactory.add( serverSessionId, databaseService );
            databaseServiceAdded = true;
            this.sessions.set( serverSessionId, {
                clientSessionId,
                databaseService,
                securityService,
                authorizationService,
                authenticatedEntity: undefined,
                expiresAt
            } );
            this.clientSessionIds.set( clientSessionId, serverSessionId );
            return serverSessionId;
        } catch( error ) {
            const cleanupErrors: unknown[] = [];
            if( databaseServiceAdded ) {
                try {
                    await databaseService.stop();
                } catch( cleanupError ) {
                    cleanupErrors.push( cleanupError );
                }
            }
            if( securityServiceAdded ) {
                try {
                    await securityService.stop();
                } catch( cleanupError ) {
                    cleanupErrors.push( cleanupError );
                }
            }
            if( authorizationServiceAdded ) {
                try {
                    await authorizationService.stop();
                } catch( cleanupError ) {
                    cleanupErrors.push( cleanupError );
                }
                authorizationServiceFactory.remove( serverSessionId );
            }
            if( databaseServiceAdded ) {
                databaseServiceFactory.remove( serverSessionId );
            }
            if( securityServiceAdded ) {
                securityServiceFactory.remove( serverSessionId );
            }
            this.sessions.delete( serverSessionId );
            this.clientSessionIds.delete( clientSessionId );
            if( cleanupErrors.length > 0 ) {
                throw new AggregateError( [error, ...cleanupErrors], "Failed to create authentication session" );
            }
            throw error;
        }
    }

    async authenticate( serverSessionId: AuthenticationSessionId, authenticatedEntity: AuthenticatedEntity ): Promise<void> {
        const session = this.sessions.get( serverSessionId );
        if( session == null || this.isExpired( session.expiresAt ) ) {
            throw new Error( "Authentication session is not active" );
        }

        const entity = SipxSessionManager.cloneAuthenticatedEntity( authenticatedEntity );
        session.authorizationService.updateAuthorizationManagers(
            entity.authorizations.map( authorization => new GenericAuthorizationManager( authorization ) )
        );
        session.authenticatedEntity = entity;
    }

    async authenticatedEntity( serverSessionId: AuthenticationSessionId ): Promise<AuthenticatedEntity | undefined> {
        const session = this.sessions.get( serverSessionId );
        if( session == null ) {
            return undefined;
        }

        if( this.isExpired( session.expiresAt ) ) {
            await this.removeSession( serverSessionId );
            return undefined;
        }

        return session.authenticatedEntity;
    }

    serverSessionIdForClient( clientSessionId: string ): AuthenticationSessionId | undefined {
        return this.clientSessionIds.get( clientSessionId );
    }

    databaseService( serverSessionId: AuthenticationSessionId ): DatabaseService | undefined {
        return this.sessions.get( serverSessionId )?.databaseService;
    }

    securityService( serverSessionId: AuthenticationSessionId ): SecurityService | undefined {
        return this.sessions.get( serverSessionId )?.securityService;
    }

    async removeSession( serverSessionId: AuthenticationSessionId ): Promise<boolean> {
        const session = this.sessions.get( serverSessionId );
        if( session == null ) {
            return false;
        }

        this.sessions.delete( serverSessionId );
        this.clientSessionIds.delete( session.clientSessionId );
        this.authorizationServiceFactory().remove( serverSessionId );
        const cleanupErrors: unknown[] = [];
        try {
            await session.databaseService.stop();
        } catch( error ) {
            cleanupErrors.push( error );
        }
        try {
            await session.authorizationService.stop();
        } catch( error ) {
            cleanupErrors.push( error );
        }
        try {
            await session.securityService.stop();
        } catch( error ) {
            cleanupErrors.push( error );
        }
        this.databaseServiceFactory().remove( serverSessionId );
        this.securityServiceFactory().remove( serverSessionId );
        if( cleanupErrors.length > 0 ) {
            throw new AggregateError( cleanupErrors, "Failed to remove authentication session" );
        }
        return true;
    }

    async clear(): Promise<void> {
        const cleanupErrors: unknown[] = [];
        for( const serverSessionId of [...this.sessions.keys()] ) {
            try {
                await this.removeSession( serverSessionId );
            } catch( error ) {
                cleanupErrors.push( error );
            }
        }
        if( cleanupErrors.length > 0 ) {
            throw new AggregateError( cleanupErrors, "Failed to clear authentication sessions" );
        }
    }

    private isExpired( expiresAt?: Date, now: Date = new Date() ): boolean {
        return expiresAt != null && now.getTime() >= expiresAt.getTime();
    }

    private static cloneAuthenticatedEntity( authenticatedEntity: AuthenticatedEntity ): AuthenticatedEntity {
        return {
            ...authenticatedEntity,
            authorizations: [...authenticatedEntity.authorizations],
            claims: new Map( authenticatedEntity.claims )
        };
    }

    private readonly sessions = new Map<AuthenticationSessionId, {
        clientSessionId: string;
        databaseService: DatabaseService;
        securityService: SecurityService;
        authorizationService: AuthorizationService;
        authenticatedEntity?: AuthenticatedEntity;
        expiresAt?: Date;
    }>();
    private readonly clientSessionIds = new Map<string, AuthenticationSessionId>();
    private readonly startingClientSessionIds = new Set<string>();
    private readonly startingServerSessionIds = new Set<AuthenticationSessionId>();
}
