import { AbstractSipxApplication, SipxApplicationName, SipxServerConfigurationManager, SipxTranslator } from "@sipxdao";
import { AllSessions, Context, Environments, Platforms, Target, Targets } from "@dao/common";
import { configurationServiceFactory, ConfigurationServiceFactory, ConfigurationServiceImpl } from "@dao/configuration";
import { databaseServiceFactory, DatabasePlatforms, DatabaseServiceFactory, GenericDatabaseFactory, GenericDatabaseService } from "@dao/database";
import { SipxRestDatabaseManager, sipxRestDatabaseName } from "@sipxdao";

export class SipxAgentApplication extends AbstractSipxApplication {

    constructor() {

        const target = ( process.env.TARGET ?? Targets.Production ) as Target;
        const configuration = new SipxServerConfigurationManager( target );

        super( SipxApplicationName, {
            environment: Environments.Server,
            platform: Platforms.Linux,
            target,
            configuration,
            translator: new SipxTranslator()
        } as Context );

        void this.start().catch( error => console.error( "Error starting sipx agent", error ) );
    }

    start(): Promise<void> {
        if( this.startPromise == null ) {
            this.startPromise = this.startApplication();
        }
        return this.startPromise;
    }

    private async startApplication(): Promise<void> {

        await super.start();
        await configurationServiceFactory.add( AllSessions, new ConfigurationServiceImpl( this.context ) );
        await databaseServiceFactory.add( AllSessions, new GenericDatabaseService( this.context ) );

        const restBaseUrl = process.env.SIPX_REST_BASE_URL
            ?? "https://" + ( process.env.SIPX_REST_HOST ?? "127.0.0.1" )
                + ":" + ( process.env.SIPX_REST_PORT ?? "8443" )
                + ( process.env.SIPX_REST_PATH ?? "/sipxconfig/rest" );

        await databaseServiceFactory.get()!.addDatabaseFactory(
            new GenericDatabaseFactory(
                DatabasePlatforms.Rest,
                sipxRestDatabaseName,
                new SipxRestDatabaseManager( { baseUrl: restBaseUrl } ),
                databaseServiceFactory.get()!
            )
        );

        this.isInitialized = true;
    }

    isInitialized = false;
    private startPromise?: Promise<void>;
}
