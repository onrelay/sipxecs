import {
    AuthenticatedEntity,
    AuthenticatedEntityTypes,
    AuthenticationCredentials,
    AuthenticationMethod,
    AuthenticationMethods,
    AuthenticationSessionId
} from "@dao/authentication";
import { AbstractAction, AbstractState, UniqueId } from "@dao/common";
import { AuthorizationTypes } from "@dao/authorization";
import { CollectionDatabase, DatabasePlatforms, databaseServiceFactory } from "@dao/database";
import { SipxUser, SipxUserDocumentName } from "../../database/spec/sipxUser";
import { isValidSipxUserId, SipxUserImpl } from "../../database/base/sipxUserImpl";
import { sipxRestDatabaseName } from "../../database/backends/rest/sipxRestDatabaseManager";
import { SipxSessionManager } from "../application/sipxSessionManager";

export type SipxAuthenticateParameters = {
    clientSessionId: string;
    authenticationMethod: AuthenticationMethod;
    credentials: AuthenticationCredentials;
    sessionManager: SipxSessionManager;
};

export class SipxAuthenticate extends AbstractAction<{
    authenticatedEntity?: AuthenticatedEntity;
    sessionId?: AuthenticationSessionId;
}> {

    private static StartState = class extends AbstractState {
        constructor( action: SipxAuthenticate ) {
            super( { name: "Start", stateMachine: action } );
            this.action = action;
        }

        protected override async onEnter(): Promise<void> {
            await super.onEnter();
            try {
                await this.action.performAuthentication();
                await this.action.finish();
            } catch( error ) {
                await this.action.finish( error as Error );
            }
        }

        private readonly action: SipxAuthenticate;
    }

    constructor( params: SipxAuthenticateParameters ) {
        const serverSessionId = UniqueId.get();
        super( { name: "sipxAuthenticate", sessionId: serverSessionId } );
        this.clientSessionId = params.clientSessionId;
        this.authenticationMethod = params.authenticationMethod;
        this.credentials = params.credentials;
        this.serverSessionId = serverSessionId;
        this.sessionManager = params.sessionManager;
        this.startState = new SipxAuthenticate.StartState( this );
    }

    private async performAuthentication(): Promise<void> {
        await this.sessionManager.addSession( this.clientSessionId, this.serverSessionId );

        try {
            const databaseService = databaseServiceFactory.get( this.sessionId );
            if( databaseService == null ) {
                throw new Error( "Database service is not configured for session" );
            }

            const configuredMethod = databaseService.context.configuration.config(
                "authentication",
                "authenticationMethod"
            );
            if( this.authenticationMethod !== configuredMethod ||
                this.authenticationMethod !== AuthenticationMethods.Basic ||
                typeof this.credentials.username !== "string" ||
                !isValidSipxUserId( this.credentials.username ) ||
                typeof this.credentials.password !== "string" ||
                this.credentials.password.length === 0 ) {
                await this.sessionManager.removeSession( this.serverSessionId );
                return;
            }

            const databaseFactory = databaseService.databaseFactory( DatabasePlatforms.Rest, sipxRestDatabaseName );
            if( databaseFactory == null ) {
                throw new Error( "sipX REST database is not configured for session" );
            }

            const users = databaseFactory.collectionDatabaseFromDocumentName(
                SipxUserDocumentName
            ) as CollectionDatabase<SipxUser> | undefined;
            if( users == null ) {
                throw new Error( "sipX user collection is not configured" );
            }

            const userUri = databaseFactory.uriFromCollectionName(
                users.collectionName(), this.credentials.username, databaseFactory.databaseManager
            );
            const record = await databaseFactory.databaseManager.readDocumentRecord( userUri );
            const user = record == null ? undefined :
                await databaseFactory.documentFromRecord( userUri, record );
            if( user != null && !(user instanceof SipxUserImpl) ) {
                throw new Error( "Unexpected sipX user document type" );
            }
            if( user == null || user.id.value() !== this.credentials.username ||
                user.pin.value() !== this.credentials.password ) {
                await this.sessionManager.removeSession( this.serverSessionId );
                return;
            }

            const authenticatedEntity: AuthenticatedEntity = {
                authorizations: [ {
                    namespace: user.namespace(),
                    authorizationType: AuthorizationTypes.Read
                } ],
                claims: new Map(),
                authenticationMethod: this.authenticationMethod,
                authenticatedEntityType: AuthenticatedEntityTypes.User,
                authenticatedEntityCollectionName: "users",
                authId: user.id.value()!,
                pinRequired: false,
                magicLinkRequired: false
            };

            await databaseService.setCurrentEntity( user );
            await this.sessionManager.authenticate( this.serverSessionId, authenticatedEntity );
            this.authenticatedEntityResult = authenticatedEntity;
        } catch( error ) {
            await this.sessionManager.removeSession( this.serverSessionId );
            throw error;
        }
    }

    readonly clientSessionId: string;
    readonly authenticationMethod: AuthenticationMethod;
    readonly credentials: AuthenticationCredentials;
    private readonly sessionManager: SipxSessionManager;

    result(): {
        authenticatedEntity?: AuthenticatedEntity;
        sessionId?: AuthenticationSessionId;
    } {
        return {
            authenticatedEntity: this.authenticatedEntityResult,
            sessionId: this.authenticatedEntityResult == null
                ? undefined
                : this.serverSessionId
        };
    }

    readonly serverSessionId: AuthenticationSessionId;
    private authenticatedEntityResult?: AuthenticatedEntity;
    protected readonly startState: AbstractState;
}