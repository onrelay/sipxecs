
import { IncomingMessage, ServerResponse } from "node:http";
import { AllSessions, ApplicationConfigurationName, Context, Environments, Language, Platforms, Target, Targets } from "@dao/common";
import { authenticationServiceFactory } from "@dao/authentication";
import { ConfigurationManager, ConfigurationServiceImpl, configurationServiceFactory, ConfigurationServiceFactory } from "@dao/configuration";
import { databaseServiceFactory, DatabaseServiceFactory, log } from "@dao/database";
import { AbstractServerRestAdapter, RestServer } from "@dao/server";
import { SipxApplicationName, AbstractSipxApplication } from "../../application/abstractSipxApplication";
import { SipxTranslator } from "../../application/sipxTranslator";
import { SipxSessionManager } from "./sipxSessionManager";
import { SipxServerConfigurationManager } from "../configuration/sipxServerConfigurationManager";
import { SipxServerDatabaseService } from "../database/sipxServerDatabaseService";
import { RouteRequestAction } from "../action/routeRequest";
import { SipxServerSecurityService } from "../security/sipxServerSecurityService";
import { securityServiceFactory } from "@dao/security";
import { SipxServerAuthenticationService } from "../authentication/sipxServerAuthenticationService";
import { authorizationServiceFactory, GenericAuthorizationService } from "@dao/authorization";

export class SipxServerApplication extends AbstractSipxApplication {

    constructor( params?: { target: Target; configuration: ConfigurationManager; baseUrl?: string; credentials?: { username: string; password: string } } ) {

        const target = params?.target ?? ( process.env.TARGET ?? Targets.Production ) as Target;
        const configurationManager = new SipxServerConfigurationManager( target );
        const configuration = params?.configuration ?? configurationManager;

        super( SipxApplicationName, {

            environment: Environments.Server,

            platform: Platforms.Linux,

            target: target,

            configuration,

            translator: new SipxTranslator( configuration.config( ApplicationConfigurationName, "defaultLanguage" ) as Language | undefined )

        } as Context );

        const baseUrl = params?.baseUrl ?? "/";
        this.sessionManager = new SipxSessionManager(
            securityService => new SipxServerDatabaseService( this.context, {
                securityService,
                configurationManager,
                credentials: params?.credentials
            } ),
            () => new SipxServerSecurityService( this.context ),
            () => databaseServiceFactory,
            () => securityServiceFactory,
            () => new GenericAuthorizationService( this.context ),
            () => authorizationServiceFactory
        );
        this.restServer = new RestServer(
            configuration,
            requestContext => new RouteRequestAction( requestContext, baseUrl, this.sessionManager )
        );
        this.context.translator.load();

    }

    async start(): Promise<void> {

        try {
            await super.start();

            await configurationServiceFactory.add( AllSessions, new ConfigurationServiceImpl( this.context ) );
            await authenticationServiceFactory.add(
                AllSessions,
                new SipxServerAuthenticationService( this.context, this.sessionManager )
            );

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

        await this.restServer.handleRequest( request, response );
    }

    addSession( clientSessionId: string ): Promise<string> {
        return this.sessionManager.addSession( clientSessionId );
    }

    removeSession( serverSessionId: string ): Promise<boolean> {
        return this.sessionManager.removeSession( serverSessionId );
    }

    isInitialized = false;

    protected readonly restServer: RestServer;
    readonly sessionManager: SipxSessionManager;
}