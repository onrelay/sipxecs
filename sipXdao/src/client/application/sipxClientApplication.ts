import { AllSessions, ApplicationConfigurationName, Context, Environments, Language, log, Observations, Platforms, Target, UniqueId } from "@dao/common";
import { AuthenticationService, authenticationServiceFactory, AuthenticationServiceFactory } from "@dao/authentication";
import { ConfigurationManager, ConfigurationServiceImpl, configurationServiceFactory, ConfigurationServiceFactory } from "@dao/configuration";
import { authorizationServiceFactory, AuthorizationServiceFactory, GenericAuthorizationService } from "@dao/authorization";
import { DatabaseServiceFactory, databaseServiceFactory } from "@dao/database";
import { securityServiceFactory } from "@dao/security";
import { SipxApplicationName, AbstractSipxApplication } from "../../application/abstractSipxApplication";
import { SipxTranslator } from "../../application/sipxTranslator";
import { SipxClientDatabaseService } from "../database/sipxClientDatabaseService";
import { SipxClientSecurityService } from "../security/sipxClientSecurityService";
import { SipxUser } from "../../database/spec/sipxUser";

const ClientSessionIdStorageKey = "sipxapp-client-session-id";

function clientSessionId(): string {
    try {
        const existingSessionId = globalThis.localStorage?.getItem( ClientSessionIdStorageKey );
        if( existingSessionId != null && existingSessionId.length > 0 && existingSessionId !== AllSessions ) {
            return existingSessionId;
        }

        const newSessionId = UniqueId.get();
        globalThis.localStorage?.setItem( ClientSessionIdStorageKey, newSessionId );
        return newSessionId;
    } catch {
        return UniqueId.get();
    }
}

export class SipxClientApplication extends AbstractSipxApplication {

    constructor( params: {
        target: Target;
        configuration: ConfigurationManager;
        authentication: ( context: Context, serverUrl: string, sessionId: string ) => AuthenticationService;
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
        this.sessionId = clientSessionId();
        this.createAuthenticationService = params.authentication;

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
            await configurationServiceFactory.add( AllSessions, new ConfigurationServiceImpl( this.context ) );
            await authorizationServiceFactory.add( AllSessions, new GenericAuthorizationService( this.context ) );
            const securityService = new SipxClientSecurityService( this.context );
            await securityServiceFactory.add( this.sessionId, securityService );
            await databaseServiceFactory.add( this.sessionId, new SipxClientDatabaseService(
                this.context,
                this.serverUrl,
                securityService
            ) );

            const authenticationService = this.createAuthenticationService( this.context, this.serverUrl, this.sessionId );
            await authenticationService.subscribe( {
                observer: this.authenticationObserver,
                observationFilter: [Observations.Update],
                onNotify: async () => {
                    this.setCurrentEntity( undefined );
                }
            } );
            await authenticationServiceFactory.add( this.sessionId, authenticationService );
            this.setCurrentEntity( undefined );

            log.traceInOut( "init()" );

        } catch( error ) {
            log.warn( "Error initializing sipx client application", error );
            throw new Error( "Error initializing sipx client application" );
        }

        this.isInitialized = true;
    }

    isInitialized = false;

    private readonly serverUrl: string;
    private readonly createAuthenticationService: ( context: Context, serverUrl: string, sessionId: string ) => AuthenticationService;

    readonly sessionId: string;

    private startPromise?: Promise<void>;

    authenticatedEntity() {
        return authenticationServiceFactory.get( this.sessionId )!.authenticatedEntity();
    }

    readonly currentEntity = (): SipxUser | undefined => this._currentEntity;

    readonly subscribeToCurrentEntity = ( listener: () => void ): (() => void) => {
        this._currentEntityListeners.add( listener );
        return () => this._currentEntityListeners.delete( listener );
    };

    setCurrentEntity( currentEntity?: SipxUser ): void {
        log.traceIn( "setCurrentEntity()" );
        try {
            this._currentEntity = currentEntity;
            for( const listener of this._currentEntityListeners ) {
                listener();
            }
        } catch( error ) {
            log.warn( "Error updating current entity", error );
            throw error;
        } finally {
            log.traceOut( "setCurrentEntity()" );
        }
    }

    private _currentEntity?: SipxUser;

    private readonly _currentEntityListeners = new Set<() => void>();

    private readonly authenticationObserver = {};
}