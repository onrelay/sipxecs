import { ApplicationConfigurationName, Context, Environments, Language, log, Platforms, Target } from "@dao/common";
import { AuthenticationService, authenticationServiceFactory, AuthenticationServiceFactory } from "@dao/authentication";
import { ConfigurationManager, configurationServiceFactory, ConfigurationServiceFactory } from "@dao/configuration";
import { authorizationServiceFactory, AuthorizationServiceFactory, GenericAuthorizationService } from "@dao/authorization";
import { GenericDatabaseFactory, GenericDatabaseService, DatabasePlatforms, DatabaseServiceFactory, databaseServiceFactory } from "@dao/database";
import { ClientRestDatabaseManager } from "@dao/client";
import { SipxApplicationName, AbstractSipxApplication } from "../../application/abstractSipxApplication";
import { SipxTranslator } from "../../application/sipxTranslator";
import { sipxRestDatabaseName } from "../../database/backends/rest/sipxRestDatabaseManager";

export class SipxClientApplication extends AbstractSipxApplication {

    constructor( params: {
        target: Target;
        configuration: ConfigurationManager;
        authentication: ( context: Context ) => AuthenticationService;
        serverUrl: string;
    } ) {

        super( SipxApplicationName, {
            environment: Environments.Client,
            platform: Platforms.Linux,
            target: params.target,
            configuration: params.configuration,
            translator: new SipxTranslator( params.configuration.config( ApplicationConfigurationName, "defaultLanguage" ) as Language | undefined )
        } as Context );

        this.serverUrl = params.serverUrl;

        ConfigurationServiceFactory.create( this.context );
        AuthorizationServiceFactory.create( new GenericAuthorizationService( this.context ) );
        DatabaseServiceFactory.create( new GenericDatabaseService( this.context ) );
        AuthenticationServiceFactory.create( params.authentication( this.context ) );

        this.context.translator.load();
        this.ready = this.init();
    }

    async init(): Promise<void> {

        try {
            await super.init();
            await configurationServiceFactory!.get().init();
            await authorizationServiceFactory!.get().init();
            await databaseServiceFactory!.get().init();

            await databaseServiceFactory!.get().addDatabaseFactory(
                new GenericDatabaseFactory(
                    DatabasePlatforms.Rest,
                    sipxRestDatabaseName,
                    new ClientRestDatabaseManager( {
                        baseUrl: this.serverUrl,
                        clientEncryption: false,
                        useArchive: false
                    } )
                )
            );

            await authenticationServiceFactory!.get().init();
            log.traceInOut( "init()" );

        } catch( error ) {
            log.warn( "Error initializing sipx client application", error );
            throw new Error( "Error initializing sipx client application" );
        }

        this.isInitialized = true;
    }

    isInitialized = false;

    readonly ready: Promise<void>;

    private readonly serverUrl: string;
}