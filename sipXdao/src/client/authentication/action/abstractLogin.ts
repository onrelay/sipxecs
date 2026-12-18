import { AbstractState, AbstractStateMachine, log, State } from "@dao/common";
import { authenticationServiceFactory, Authentication, AuthenticationCredentials, AuthenticationMethod, AuthenticationMethods } from "@dao/authentication";

export abstract class AbstractLogin extends AbstractStateMachine {

    abstract login( credentials: AuthenticationCredentials ): Promise<void>;

    static async create( sessionId: string ): Promise<AbstractLogin> {
        const service = authenticationServiceFactory?.get( sessionId );
        if( service == null ) {
            throw new Error( "Authentication service is not available" );
        }

        const maxRetries = await service.maxRetries();
        switch( await service.authenticationMethod() ) {
            case AuthenticationMethods.Basic: {
                const { BasicLogin } = await import( "./basicLogin" );
                return new BasicLogin( maxRetries, sessionId );
            }
            case AuthenticationMethods.MagicLink: {
                const { MagicLinkLogin } = await import( "./magicLinkLogin" );
                return new MagicLinkLogin( maxRetries, sessionId );
            }
            default:
                throw new Error( "No client login flow is implemented for the configured authentication method" );
        }
    }

    private static GenericState = class extends AbstractState {
        constructor( params: { name: string; stateMachine: AbstractLogin } ) {
            super( params );
            this.login = params.stateMachine;
        }

        readonly login: AbstractLogin;
    }

    private static StartState = class extends AbstractLogin.GenericState {
        submitCredentials = async ( credentials: AuthenticationCredentials ): Promise<State | null> => {
            log.traceIn( "Login.Start.submitCredentials()" );
            try {
                return await this.login.prepareAuthentication( this.login.authenticationMethod, credentials );
            } catch( error ) {
                log.warn( "Error submitting login credentials", error );
                throw error;
            } finally {
                log.traceOut( "Login.Start.submitCredentials()" );
            }
        }

        authenticate = async ( command: { method: AuthenticationMethod; credentials: AuthenticationCredentials } ): Promise<State | null> => {
            return this.login.prepareAuthentication( command.method, command.credentials );
        }
    }

    private static AuthenticatingState = class extends AbstractLogin.GenericState {
        protected override async onEnter(): Promise<State> {
            const command = this.login.authenticationCommand;
            this.login.authenticationCommand = undefined;
            if( command == null ) {
                throw new Error( "Authentication command is missing" );
            }
            return this.login.callService( command.method, command.credentials );
        }

        onNotify = async ( entity?: Authentication ): Promise<State | null> => {
            return this.login.authenticationState( entity );
        }
    }

    private static WaitingForPinState = class extends AbstractLogin.GenericState {
        submitPin = async ( pin: string ): Promise<State | null> => {
            this.login.authenticationCommand = { method: AuthenticationMethods.EmailSecondFactor, credentials: { pin } };
            return this.login.authenticatingState;
        }
    }

    private static WaitingForMagicLinkState = class extends AbstractLogin.GenericState {
        confirmMagicLink = async ( token: string ): Promise<State | null> => {
            this.login.authenticationCommand = { method: AuthenticationMethods.MagicLink, credentials: { magicLinkToken: token } };
            return this.login.authenticatingState;
        }
    }

    private static FailedState = class extends AbstractLogin.GenericState {
        retry = async (): Promise<State> => {
            log.traceIn( "Login.Failed.retry()" );
            try {
                return this.login.startState;
            } catch( error ) {
                log.warn( "Error retrying login", error );
                throw error;
            } finally {
                log.traceOut( "Login.Failed.retry()" );
            }
        }
    }

    private static FinishState = class extends AbstractState {
    }

    protected constructor( maxRetries: number, sessionId: string ) {
        super( { name: "login" } );
        this._maxRetries = maxRetries;
        this._sessionId = sessionId;
        this.startState = new AbstractLogin.StartState( { name: "Start", stateMachine: this } );
        this.finishState = new AbstractLogin.FinishState( { name: "Finish", stateMachine: this } );
        this.authenticatingState = new AbstractLogin.AuthenticatingState( { name: "Authenticating", stateMachine: this } );
        this.waitingForPinState = new AbstractLogin.WaitingForPinState( { name: "WaitingForPin", stateMachine: this } );
        this.waitingForMagicLinkState = new AbstractLogin.WaitingForMagicLinkState( { name: "WaitingForMagicLink", stateMachine: this } );
        this.failedState = new AbstractLogin.FailedState( { name: "Failed", stateMachine: this } );
    }

    protected async begin( method: AuthenticationMethod, credentials: AuthenticationCredentials ): Promise<void> {
        if( this.currentState() == null ) {
            await this.start();
        }
        await this.signal( "authenticate", { method, credentials } );
    }

    protected async beginConfigured( expectedMethod: AuthenticationMethod, credentials: AuthenticationCredentials ): Promise<void> {
        await this.begin( expectedMethod, credentials );
    }

    private async prepareAuthentication( expectedMethod: AuthenticationMethod, credentials: AuthenticationCredentials ): Promise<State> {
        const service = authenticationServiceFactory?.get( this._sessionId );
        if( service == null ) {
            throw new Error( "Authentication service is not available" );
        }

        const configuredMethod = await service.authenticationMethod();
        if( configuredMethod !== expectedMethod ) {
            throw new Error( "Login flow does not match the configured authentication method" );
        }

        if( expectedMethod === AuthenticationMethods.MagicLink && credentials.magicLinkToken == null &&
            (credentials.email == null || credentials.email.length === 0) ) {
            throw new Error( "An email address is required" );
        }
        this.authenticationCommand = { method: configuredMethod, credentials };
        return this.authenticatingState;
    }

    protected async callService( method: AuthenticationMethod, credentials: AuthenticationCredentials ): Promise<State> {
        let notified = false;
        let authentication: Authentication | undefined;
        const service = authenticationServiceFactory?.get( this._sessionId );
        if( service == null ) {
            throw new Error( "Authentication service is not available" );
        }
        await service.login( method, credentials, async entity => {
            notified = true;
            authentication = entity;
        }, this._sessionId );
        if( !notified ) {
            throw new Error( "Authentication service did not report a result" );
        }
        return this.authenticationState( authentication );
    }

    private authenticationState( entity?: Authentication ): State {
        if( entity == null ) {
            return this.fail( new Error( "Authentication failed" ) );
        }
        if( entity.pinRequired ) {
            return this.waitingForPinState;
        }
        if( entity.magicLinkRequired ) {
            return this.waitingForMagicLinkState;
        }
        return this.finishState;
    }

    protected override stateEntryFailed( error: unknown ): State {
        if( this.currentState() !== this.authenticatingState ) {
            throw error;
        }
        return this.fail( error instanceof Error ? error : new Error( "Authentication failed" ) );
    }

    private fail( error: Error ): State {
        log.traceIn( "Login.fail()" );
        try {
            this._failedAttempts++;
            this.setError( error );
            if( this._failedAttempts > this._maxRetries ) {
                return this.finishState;
            }
            return this.failedState;
        } catch( failureError ) {
            log.warn( "Error handling login failure", failureError );
            throw failureError;
        } finally {
            log.traceOut( "Login.fail()" );
        }
    }

    onNotify = async ( entity?: Authentication ): Promise<void> => {
        await this.signal( "onNotify", entity );
    }

    submitPin = async ( pin: string ): Promise<void> => {
        await this.signal( "submitPin", pin );
    }

    confirmMagicLink = async ( token: string ): Promise<void> => {
        if( this.currentState() === this.waitingForMagicLinkState ) {
            await this.signal( "confirmMagicLink", token );
            return;
        }
        await this.begin( AuthenticationMethods.MagicLink, { magicLinkToken: token } );
    }

    private readonly _maxRetries: number;
    private readonly _sessionId: string;
    private _failedAttempts = 0;
    private authenticationCommand?: { method: AuthenticationMethod; credentials: AuthenticationCredentials };

    protected abstract readonly authenticationMethod: AuthenticationMethod;

    protected readonly startState: AbstractState;
    protected readonly finishState: AbstractState;
    protected readonly authenticatingState: AbstractState;
    protected readonly waitingForPinState: AbstractState;
    protected readonly waitingForMagicLinkState: AbstractState;
    protected readonly failedState: AbstractState;
}
