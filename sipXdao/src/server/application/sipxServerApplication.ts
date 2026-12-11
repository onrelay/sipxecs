
import { IncomingMessage, ServerResponse } from "node:http";
import { ApplicationConfigurationName, Context, Environments, Language, Platforms, Target, Targets } from "@dao/common";
import { authenticationServiceFactory, AuthenticationServiceFactory } from "@dao/authentication";
import { ConfigurationManager, configurationServiceFactory, ConfigurationServiceFactory } from "@dao/configuration";
import { databaseServiceFactory, DatabaseServiceFactory, log } from "@dao/database";
import { AbstractServerRestAdapter } from "@dao/server";
import { SipxApplicationName, AbstractSipxApplication } from "../../application/abstractSipxApplication";
import { SipxTranslator } from "../../application/sipxTranslator";
import { SipxServerAuthenticationService } from "../authentication/sipxServerAuthenticationService";
import { SipxServerConfigurationManager } from "../configuration/sipxServerConfigurationManager";
import { SipxServerDatabaseService } from "../database/sipxServerDatabaseService";

export class SipxServerApplication extends AbstractSipxApplication {

    constructor( params?: { target: Target; configuration: ConfigurationManager; baseUrl?: string; credentials?: { username: string; password: string } } ) {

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

        const baseUrl = params?.baseUrl ?? "/";
        this.restTransport = new AbstractServerRestAdapter( configuration );
        this.authenticationService = new SipxServerAuthenticationService( this.context, baseUrl, this.restTransport, configuration );

        ConfigurationServiceFactory.create( this.context );

        DatabaseServiceFactory.create(
            new SipxServerDatabaseService( this.context, {
                sipxRestConfiguration,
                bridgeConfiguration: configuration,
                baseUrl,
                router: this.restTransport,
                credentials: params?.credentials
            } )
        );

        AuthenticationServiceFactory.create( this.authenticationService );

        this.context.translator.load();

    }

    async start(): Promise<void> {

        try {
            await super.start();

            await configurationServiceFactory!.get().start();

            await databaseServiceFactory!.get().start();

            await authenticationServiceFactory!.get().start();

            log.traceInOut( "init()");

        } catch( error ) {

            log.warn( "Error initializing sipx client application", error );
            
            throw new Error( "Error initializing sipx client application" ); 
        }

        this.isInitialized = true;
    }

    async handleRequest( request: IncomingMessage, response: ServerResponse ): Promise<void> {

        if( !this.isInitialized ) {
            response.statusCode = 503;
            response.end();
            return;
        }

        await this.restTransport.handleRequest( request, response );
    }

    isInitialized = false;

    private readonly authenticationService: SipxServerAuthenticationService;

    protected readonly restTransport: AbstractServerRestAdapter;
}