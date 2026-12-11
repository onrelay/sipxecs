import { ApplicationConfigurationName, Context, Environments, Language, log, Platforms, Target } from "@dao/common";
import { AuthenticationService, authenticationServiceFactory, AuthenticationServiceFactory } from "@dao/authentication";
import { ConfigurationManager, configurationServiceFactory, ConfigurationServiceFactory } from "@dao/configuration";
import { authorizationServiceFactory, AuthorizationServiceFactory, GenericAuthorizationService } from "@dao/authorization";
import { DatabaseServiceFactory, databaseServiceFactory } from "@dao/database";
import { SipxApplicationName, AbstractSipxApplication } from "../../application/abstractSipxApplication";
import { SipxTranslator } from "../../application/sipxTranslator";
import { SipxClientDatabaseService } from "../database/sipxClientDatabaseService";

export class SipxClientApplication extends AbstractSipxApplication {

    constructor( params: {
        target: Target;
        configuration: ConfigurationManager;
        authentication: ( context: Context, serverUrl: string ) => AuthenticationService;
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
        DatabaseServiceFactory.create( new SipxClientDatabaseService( this.context, this.serverUrl ) );
        AuthenticationServiceFactory.create( params.authentication( this.context, this.serverUrl ) );

        this.context.translator.load();
    }

    start(): Promise<void> {
        if( this.startPromise == null ) {
            this.startPromise = this.startApplication();
        }
        return this.startPromise;
    }

    private async startApplication(): Promise<void> {

        try {
            await super.start();
            await configurationServiceFactory!.get().start();
            await authorizationServiceFactory!.get().start();
            await databaseServiceFactory!.get().start();

            await authenticationServiceFactory!.get().start();

            log.traceInOut( "init()" );

        } catch( error ) {
            log.warn( "Error initializing sipx client application", error );
            throw new Error( "Error initializing sipx client application" );
        }

        this.isInitialized = true;
    }

    isInitialized = false;

    private readonly serverUrl: string;

    private startPromise?: Promise<void>;

    authenticatedEntity() {
        return authenticationServiceFactory!.get().authenticatedEntity();
    }
}