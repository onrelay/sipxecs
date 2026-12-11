import { Context } from "@dao/common";
import { ConfigurationManager } from "@dao/configuration";
import { AbstractDatabaseService, DatabasePlatforms, GenericDatabaseFactory } from "@dao/database";
import { AbstractServerRestDatabaseAdapter, AbstractServerRestAdapter } from "@dao/server";
import { SipxRestDatabaseManager, sipxRestDatabaseName } from "../../database/backends/rest/sipxRestDatabaseManager";

export class SipxServerDatabaseService extends AbstractDatabaseService {

    constructor( context: Context, private readonly params: {
        sipxRestConfiguration: ConfigurationManager;
        bridgeConfiguration: ConfigurationManager;
        baseUrl: string;
        router: AbstractServerRestAdapter;
        credentials?: { username: string; password: string };
    } ) {

        super( context );
    }

    protected async onStart(): Promise<void> {

        const sipxRestConfiguration = this.params.sipxRestConfiguration;
        const sipxRestBaseUrl = "https://" +
            sipxRestConfiguration.config( "sipxRest", "host" ) + ":" +
            sipxRestConfiguration.config( "sipxRest", "port" ) +
            sipxRestConfiguration.config( "sipxRest", "path" );

        const databaseManager = new SipxRestDatabaseManager( {
            baseUrl: sipxRestBaseUrl,
            credentials: this.params.credentials
        } );

        await this.addDatabaseFactory(
            new GenericDatabaseFactory( DatabasePlatforms.Rest, sipxRestDatabaseName, databaseManager )
        );

        const adapter = new AbstractServerRestDatabaseAdapter( this.params.bridgeConfiguration, databaseManager );
        const basePath = new URL( this.params.baseUrl, "http://localhost" ).pathname.replace( /\/+$/, "" );
        this.params.router.register( basePath || "/", adapter, true );
    }

    protected async onStop(): Promise<void> {}
}