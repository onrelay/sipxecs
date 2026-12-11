import { AbstractSipxApplication, SipxApplicationName, SipxTranslator } from "@sipxdao";
import { Context, Environments, Platforms, Target, Targets } from "@dao/common";
import { configurationServiceFactory, ConfigurationServiceFactory } from "@dao/configuration";
import { DatabasePlatforms, databaseServiceFactory, DatabaseServiceFactory, GenericDatabaseFactory, GenericDatabaseService } from "@dao/database";
import { SipxRestDatabaseManager, sipxRestDatabaseName } from "@sipxdao";

export class SipxAgentApplication extends AbstractSipxApplication {

    constructor() {

        const target = ( process.env.TARGET ?? Targets.Production ) as Target;

        super( SipxApplicationName, {
            environment: Environments.Server,
            platform: Platforms.Linux,
            target,
            translator: new SipxTranslator()
        } as Context );

        ConfigurationServiceFactory.create( this.context );
        DatabaseServiceFactory.create( new GenericDatabaseService( this.context ) );

        void this.start();
    }

    async start(): Promise<void> {

        await super.start();
        await configurationServiceFactory?.get().start();
        await databaseServiceFactory?.get().start();

        const restBaseUrl = process.env.SIPX_REST_BASE_URL
            ?? `https://${process.env.SIPX_REST_HOST ?? "127.0.0.1"}:${process.env.SIPX_REST_PORT ?? "8443"}${process.env.SIPX_REST_PATH ?? "/sipxconfig/rest"}`;

        await databaseServiceFactory?.get().addDatabaseFactory(
            new GenericDatabaseFactory(
                DatabasePlatforms.Rest,
                sipxRestDatabaseName,
                new SipxRestDatabaseManager( { baseUrl: restBaseUrl } )
            )
        );

        this.isInitialized = true;
    }

    isInitialized = false;
}
