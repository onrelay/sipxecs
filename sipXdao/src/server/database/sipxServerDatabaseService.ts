import { AuthorizationTypes, Context } from "@dao/common";
import { ConfigurationManager } from "@dao/configuration";
import { CollectionDatabase, DatabasePlatforms, GenericDatabaseFactory, GenericDatabaseService } from "@dao/database";
import { SecurityService } from "@dao/security";
import { SipxRestDatabaseManager, sipxRestDatabaseName } from "../../database/backends/rest/sipxRestDatabaseManager";
import { SipxUser, SipxUserDocumentName } from "../../database/spec/sipxUser";

export class SipxServerDatabaseService extends GenericDatabaseService {

    constructor( context: Context, private readonly params: {
        securityService: SecurityService;
        configurationManager: ConfigurationManager;
        credentials?: { username: string; password: string };
        privileged?: boolean;
    } ) {

        super( context, undefined, params.securityService );
    }

    protected async onStart(): Promise<void> {

        await super.onStart();

        const configurationManager = this.params.configurationManager;
        const databaseManager = new SipxRestDatabaseManager( {
            configurationManager,
            credentials: this.params.credentials
        } );

        const databaseFactory = new GenericDatabaseFactory(
            DatabasePlatforms.Rest,
            sipxRestDatabaseName,
            databaseManager,
            this
        );
        await this.addDatabaseFactory( databaseFactory );

        if( this.params.privileged ) {
            const users = databaseFactory.collectionDatabaseFromDocumentName(
                SipxUserDocumentName
            ) as CollectionDatabase<SipxUser> | undefined;
            if( users == null ) {
                throw new Error( "sipX user collection is not configured" );
            }
            const systemUser = users.newDocument( users.path() + "/system" );
            systemUser.authorizations.unshift( { namespace: "**", authorizationTypes: [AuthorizationTypes.All] } );
            await this.setAuthorizedEntity( systemUser );
        }
    }
}