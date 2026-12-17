import {
    Authentication,
    AuthorizedEntityTypes,
    AuthenticationCredentials,
    AuthenticationMethod,
    AuthenticationMethods,
    AuthenticationSessionId
} from "@dao/authentication";
import { AbstractAction, AbstractState, AllSessions, UniqueId } from "@dao/common";
import { CollectionDatabase, Comparators, DatabasePlatforms, databaseServiceFactory } from "@dao/database";
import { SessionManager } from "@dao/server";
import { SipxUser } from "../../database/spec/sipxUser";
import { SipxUserImpl } from "../../database/base/sipxUserImpl";
import { sipxRestDatabaseName } from "../../database/backends/rest/sipxRestDatabaseManager";

export type SipxAuthenticateParameters = {
    clientSessionId: string;
    authenticationMethod: AuthenticationMethod;
    credentials: AuthenticationCredentials;
    sessionManager: SessionManager;
};

export class SipxAuthenticate extends AbstractAction<{
    authentication?: Authentication;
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
                !SipxUserImpl.isValidSipxUserId( this.credentials.username ) ||
                typeof this.credentials.password !== "string" ||
                this.credentials.password.length === 0 ) {
                await this.sessionManager.removeSession( this.serverSessionId );
                return;
            }

            const privilegedService = databaseServiceFactory.get( AllSessions );
            const databaseFactory = privilegedService?.databaseFactory( DatabasePlatforms.Rest, sipxRestDatabaseName );
            const sessionDatabaseFactory = databaseService.databaseFactory( DatabasePlatforms.Rest, sipxRestDatabaseName );
            if( databaseFactory == null || sessionDatabaseFactory == null ) {
                throw new Error( "sipX REST database is not configured for session" );
            }

            const documentName: unknown = databaseService.context.configuration.config( "authenticationLookup", "documentName" );
            const property: unknown = databaseService.context.configuration.config( "authenticationLookup", "property" );
            if( typeof documentName !== "string" || documentName.length === 0 ||
                typeof property !== "string" || property.length === 0 ) {
                throw new Error( "sipX authentication lookup is not configured" );
            }
            const users = databaseFactory.collectionDatabaseFromDocumentName(
                documentName
            ) as CollectionDatabase<SipxUser> | undefined;
            if( users == null ) {
                throw new Error( "sipX user collection is not configured" );
            }

            const matchingUsers = await users.documents( [{
                property, comparator: Comparators.Equal, value: this.credentials.username
            }] );
            if( matchingUsers.size > 1 ) {
                throw new Error( "Multiple sipX users match authentication credentials" );
            }
            const user = matchingUsers.values().next().value;
            if( user != null && !(user instanceof SipxUserImpl) ) {
                throw new Error( "Unexpected sipX user document type" );
            }
            if( user == null || user.id.value() !== this.credentials.username ||
                user.pin.value() !== this.credentials.password ) {
                await this.sessionManager.removeSession( this.serverSessionId );
                return;
            }

            const authentication: Authentication = {
                claims: new Map(),
                authenticationMethod: this.authenticationMethod,
                authorizedEntityType: AuthorizedEntityTypes.User,
                authorizedEntityCollectionName: "users",
                authId: user.id.value()!,
                pinRequired: false,
                magicLinkRequired: false
            };

            const sessionUser = await sessionDatabaseFactory.documentFromRecord( user.path(), await user.toRecord() );
            if( !(sessionUser instanceof SipxUserImpl) || sessionUser.id.value() !== user.id.value() ) {
                throw new Error( "Unable to initialize session user" );
            }
            await this.sessionManager.authenticate( this.serverSessionId, authentication, sessionUser );
            this.authenticationResult = authentication;
        } catch( error ) {
            await this.sessionManager.removeSession( this.serverSessionId );
            throw error;
        }
    }

    readonly clientSessionId: string;
    readonly authenticationMethod: AuthenticationMethod;
    readonly credentials: AuthenticationCredentials;
    private readonly sessionManager: SessionManager;

    result(): {
        authentication?: Authentication;
        sessionId?: AuthenticationSessionId;
    } {
        return {
            authentication: this.authenticationResult,
            sessionId: this.authenticationResult == null
                ? undefined
                : this.serverSessionId
        };
    }

    readonly serverSessionId: AuthenticationSessionId;
    private authenticationResult?: Authentication;
    protected readonly startState: AbstractState;
}