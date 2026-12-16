import { Context } from "@dao/common";
import { ConfigurationManager } from "@dao/configuration";
import { DatabasePlatforms, GenericDatabaseFactory, GenericDatabaseService } from "@dao/database";
import { SecurityService } from "@dao/security";
import { SipxRestDatabaseManager, sipxRestDatabaseName } from "../../database/backends/rest/sipxRestDatabaseManager";

export class SipxServerDatabaseService extends GenericDatabaseService {

    constructor( context: Context, private readonly params: {
        securityService: SecurityService;
        configurationManager: ConfigurationManager;
        credentials?: { username: string; password: string };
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

        await this.addDatabaseFactory(
            new GenericDatabaseFactory(
                DatabasePlatforms.Rest,
                sipxRestDatabaseName,
                databaseManager,
                this
            )
        );

    }

    protected async onStop(): Promise<void> {}
}