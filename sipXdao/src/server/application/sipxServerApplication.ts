
import { ApplicationConfigurationName, Context, Environments, Language, Platforms, Target, Targets } from "@dao/common";
import { ConfigurationManager, configurationServiceFactory, ConfigurationServiceFactory } from "@dao/configuration";
import { DatabasePlatforms, databaseServiceFactory, DatabaseServiceFactory, GenericDatabaseFactory, GenericDatabaseService, log } from "@dao/database";
import { ServerRestDatabaseTransport } from "@dao/server";
import { SipxApplicationName, AbstractSipxApplication } from "../../application/abstractSipxApplication";
import { SipxRestDatabaseManager, sipxRestDatabaseName } from "../../database/backends/rest/sipxRestDatabaseManager";
import { SipxTranslator } from "../../application/sipxTranslator";
import { SipxServerConfigurationManager } from "../configuration/sipxServerConfigurationManager";

export class SipxServerApplication extends AbstractSipxApplication {

    constructor( params?: { target: Target; configuration: ConfigurationManager; credentials?: { username: string; password: string } } ) {

        const target = params?.target ?? ( process.env.TARGET ?? Targets.Production ) as Target;
        const sipxRestConfiguration = new SipxServerConfigurationManager( target );
        const configuration = params?.configuration ?? sipxRestConfiguration;

        super( SipxApplicationName, {

            environment: Environments.Server,

            platform: Platforms.Linux,

            target: target,

            configuration,

            translator: new SipxTranslator( configuration.config( ApplicationConfigurationName, "defaultLanguage" ) as Language | undefined )

        } as Context );

        this.sipxRestConfiguration = sipxRestConfiguration;
        this.bridgeConfiguration = configuration;
        this.sipxRestCredentials = params?.credentials;

        ConfigurationServiceFactory.create( this.context );

        DatabaseServiceFactory.create( 
            new GenericDatabaseService( this.context )
        );

        this.context.translator.load();

        this.ready = this.init();
    }

    async init(): Promise<void> {

        try {
            await super.init();

            await configurationServiceFactory!.get().init();

            await databaseServiceFactory!.get().init();

            const sipxRestBaseUrl = "https://" + 
                this.sipxRestConfiguration.config( "sipxRest", "host") + 
                ":" +
                this.sipxRestConfiguration.config( "sipxRest", "port") + 
                this.sipxRestConfiguration.config( "sipxRest", "path");

            const databaseManager = new SipxRestDatabaseManager( {
                baseUrl: sipxRestBaseUrl,
                credentials: this.sipxRestCredentials
            } );

            await databaseServiceFactory!.get().addDatabaseFactory(
                new GenericDatabaseFactory(
                    DatabasePlatforms.Rest,
                    sipxRestDatabaseName,
                    databaseManager
                )
            );

            this.restDatabaseTransport = new ServerRestDatabaseTransport( this.bridgeConfiguration, databaseManager );

            log.traceInOut( "init()");

        } catch( error ) {

            log.warn( "Error initializing sipx client application", error );
            
            throw new Error( "Error initializing sipx client application" ); 
        }

        this.isInitialized = true;
    }

    isInitialized = false;

    readonly ready: Promise<void>;

    private readonly sipxRestConfiguration: ConfigurationManager;

    private readonly bridgeConfiguration: ConfigurationManager;

    private readonly sipxRestCredentials?: { username: string; password: string };

    protected restDatabaseTransport?: ServerRestDatabaseTransport;
}