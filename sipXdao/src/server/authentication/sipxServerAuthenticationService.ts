import { Context } from "@dao/common";
import { ConfigurationManager } from "@dao/configuration";
import { AuthenticationCredentials, AuthenticationMethod, AuthenticationMethods, AuthenticatedEntity, AuthenticatedEntityTypes } from "@dao/authentication";
import { CollectionDatabase, DatabasePlatforms, databaseServiceFactory } from "@dao/database";
import { ServerRestAuthenticationAdapter, AbstractServerRestAdapter } from "@dao/server";
import { AbstractSipxAuthenticationService } from "../../authentication/abstractSipxAuthenticationService";
import { SipxUser, SipxUserDocumentName } from "../../database/spec/sipxUser";
import { sipxRestDatabaseName } from "../../database/backends/rest/sipxRestDatabaseManager";

export class SipxServerAuthenticationService extends AbstractSipxAuthenticationService {

    constructor( context: Context, baseUrl: string, router: AbstractServerRestAdapter, configuration: ConfigurationManager ) {

        super( context );

        new ServerRestAuthenticationAdapter( configuration, baseUrl, router, this );
    }

    async login(
        authenticationMethod: AuthenticationMethod,
        authenticationCredentials: AuthenticationCredentials,
        onNotify: ( authenticatedEntity?: AuthenticatedEntity ) => Promise<void>
    ): Promise<void> {

        const configuredMethod = await this.authenticationMethod();
        if( authenticationMethod !== configuredMethod ||
            authenticationMethod !== AuthenticationMethods.Basic ||
            typeof authenticationCredentials.username !== "string" ||
            authenticationCredentials.username.length === 0 ||
            typeof authenticationCredentials.password !== "string" ) {
            await onNotify();
            return;
        }

        try {
            const databaseFactory = databaseServiceFactory!.get().databaseFactory( DatabasePlatforms.Rest, sipxRestDatabaseName );
            if( databaseFactory == null ) {
                throw new Error( "sipX REST database is not configured" );
            }

            const users = databaseFactory.collectionDatabaseFromDocumentName( SipxUserDocumentName ) as CollectionDatabase<SipxUser> | undefined;
            if( users == null ) {
                throw new Error( "sipX user collection is not configured" );
            }

            const user = await users.document( authenticationCredentials.username );
            if( user == null || user.pin.value() !== authenticationCredentials.password ) {
                await onNotify();
                return;
            }

            const authenticatedEntity: AuthenticatedEntity = {
                authorizations: [],
                claims: new Map(),
                authenticationMethod,
                authenticatedEntityType: AuthenticatedEntityTypes.User,
                authenticatedEntityCollectionName: "users",
                authId: user.userName.value() ?? authenticationCredentials.username,
                pinRequired: false,
                magicLinkRequired: false
            };

            await onNotify( authenticatedEntity );
        } catch( error ) {
            throw error;
        }
    }

    async logout(): Promise<void> {
    }
}
