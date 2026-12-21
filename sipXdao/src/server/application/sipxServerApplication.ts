
import { IncomingMessage, ServerResponse } from "node:http";
import { AllSessions, ApplicationConfigurationName, Context, Environments, Language, Platforms, Target, Targets } from "@dao/common";
import { authenticationServiceFactory } from "@dao/authentication";
import { ConfigurationManager, ConfigurationServiceImpl, configurationServiceFactory, ConfigurationServiceFactory } from "@dao/configuration";
import { databaseServiceFactory, DatabaseServiceFactory, log } from "@dao/database";
import { GenericSessionManager, RestServer, SessionManager } from "@dao/server";
import { SipxApplicationName, AbstractSipxApplication } from "../../application/abstractSipxApplication";
import { SipxTranslator } from "../../application/sipxTranslator";
import { SipxServerConfigurationManager } from "../configuration/sipxServerConfigurationManager";
import { SipxServerDatabaseService } from "../database/sipxServerDatabaseService";
import { RouteRequestAction } from "../action/routeRequest";
import { SipxServerSecurityService } from "../security/sipxServerSecurityService";
import { SecurityService, securityServiceFactory } from "@dao/security";
import { SipxServerAuthenticationService } from "../authentication/sipxServerAuthenticationService";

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
        this.createSecurityService = () => new SipxServerSecurityService( this.context );
        this.createDatabaseService = ( securityService, privileged = false ) => new SipxServerDatabaseService(
            this.context, { securityService, configurationManager, credentials: params?.credentials, privileged }
        );
        this.sessionManager = new GenericSessionManager(
            securityService => this.createDatabaseService( securityService ),
            () => this.createSecurityService(),
            () => databaseServiceFactory,
            () => securityServiceFactory
        );
        this.restServer = new RestServer(
            configuration,
            requestContext => new RouteRequestAction( requestContext, baseUrl, this.sessionManager )
        );
    }

    async start(): Promise<void> {

        let securityServiceAdded = false;
        let databaseServiceAdded = false;
        let configurationServiceAdded = false;
        try {
            await super.start();

            await configurationServiceFactory.add( AllSessions, new ConfigurationServiceImpl( this.context ) );
            configurationServiceAdded = true;
            this.context.translator.load();
            const securityService = this.createSecurityService();
            await securityServiceFactory.add( AllSessions, securityService );
            securityServiceAdded = true;
            await databaseServiceFactory.add( AllSessions, this.createDatabaseService( securityService, true ) );
            databaseServiceAdded = true;
            await authenticationServiceFactory.add(
                AllSessions,
                new SipxServerAuthenticationService( this.context, this.sessionManager )
            );

            log.traceInOut( "start()");

        } catch( error ) {

            const cleanupErrors: unknown[] = [];
            for( const [added, factory] of [
                [databaseServiceAdded, databaseServiceFactory],
                [securityServiceAdded, securityServiceFactory],
                [configurationServiceAdded, configurationServiceFactory]
            ] as const ) {
                if( added ) {
                    try {
                        await factory.get( AllSessions )?.stop();
                    } catch( cleanupError ) {
                        cleanupErrors.push( cleanupError );
                    }
                    factory.remove( AllSessions );
                }
            }
            log.warn( "Error initializing sipx server application", error );
            if( cleanupErrors.length > 0 ) {
                throw new AggregateError( [error, ...cleanupErrors], "Failed to initialize sipx server application" );
            }
            throw error;
        }

        this.isInitialized = true;
    }

    async stop(): Promise<void> {
        if( !this.isInitialized ) {
            return;
        }
        this.isInitialized = false;
        const cleanupErrors: unknown[] = [];
        try {
            await this.sessionManager.clear();
        } catch( error ) {
            cleanupErrors.push( error );
        }
        for( const factory of [
            authenticationServiceFactory,
            databaseServiceFactory,
            securityServiceFactory,
            configurationServiceFactory
        ] ) {
            try {
                await factory.get( AllSessions )?.stop();
            } catch( error ) {
                cleanupErrors.push( error );
            }
            factory.remove( AllSessions );
        }
        if( cleanupErrors.length > 0 ) {
            throw new AggregateError( cleanupErrors, "Failed to stop sipx server application" );
        }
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
    readonly sessionManager: SessionManager;
    private readonly createSecurityService: () => SipxServerSecurityService;
    private readonly createDatabaseService: ( securityService: SecurityService, privileged?: boolean ) => SipxServerDatabaseService;
}