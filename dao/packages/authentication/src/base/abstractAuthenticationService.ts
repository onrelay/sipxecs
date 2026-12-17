import { AbstractService, Context, Environments, Logger, LoggerFactory, Monitor, Observation, Observations } from "@dao/common";
import { AuthenticationService, AuthenticationServiceName } from "../spec/authenticationService";
import { Authentication } from "../types/authentication";
import { AuthenticationCredentials } from "../types/authenticationCredentials";
import { AuthenticationMethod, AuthenticationMethods } from "../defs/authenticationMethod";
import { AuthenticationSessionId } from "../types/entitySession";
import { AuthenticationConfigurationName, AuthenticationMethodConfigurationKey, AuthenticationMaxRetriesConfigurationKey } from "../spec/authenticationService";

export let log : Logger;

export const DefaultMaxRetries = 3;

export abstract class AbstractAuthenticationService extends AbstractService implements AuthenticationService {

    constructor( context : Context ) {

        super( context );

        try {

        } catch (error) {

            throw new Error( (error as any).message ); 
        }
    }


    protected async onStart() : Promise<void> {
        log = LoggerFactory.logger( this.name );
        log.traceInOut( "onStart()" );
    }

    protected async onStop() : Promise<void> {
        await this.setAuthentication( undefined );
    }

    async authenticationMethod() : Promise<AuthenticationMethod> {
        const method = this.context.configuration.config(
            AuthenticationConfigurationName,
            AuthenticationMethodConfigurationKey
        );

        if( typeof method !== "string" || !Object.values( AuthenticationMethods ).includes( method as AuthenticationMethod ) ) {
            throw new Error( "Invalid configured authentication method" );
        }

        return method as AuthenticationMethod;
    }

    async maxRetries() : Promise<number> {
        log.traceIn( "maxRetries()" );
        try {
            const maxRetries = this.context.configuration.config(
                AuthenticationConfigurationName,
                AuthenticationMaxRetriesConfigurationKey
            ) ?? DefaultMaxRetries;

            if( typeof maxRetries !== "number" || !Number.isSafeInteger( maxRetries ) || maxRetries < 0 ) {
                throw new Error( "Invalid configured maximum authentication retries" );
            }

            return maxRetries;
        } catch( error ) {
            log.warn( "Error reading maximum authentication retries", error );
            throw error;
        } finally {
            log.traceOut( "maxRetries()" );
        }
    }

    authentication() : Authentication | undefined {
        return this._authentication;
    }

    protected async setAuthentication( authentication?: Authentication ) : Promise<void> {
        log.traceIn( "setAuthentication()" );
        try {
            this._authentication = authentication;
            await this.notify( Observations.Update, undefined, authentication );
        } catch( error ) {
            log.warn( "Error updating authentication", error );
            throw error;
        } finally {
            log.traceOut( "setAuthentication()" );
        }
    }


    abstract login(
        _authenticationMethod : AuthenticationMethod,
        _authenticationCredentials : AuthenticationCredentials,
        _onNotify : ( authentication? : Authentication, sessionId? : AuthenticationSessionId ) => Promise<void>,
        _clientSessionId: string
    ) : Promise<void>;

    abstract logout() : Promise<void>;

    isRunning = false;

    readonly name = AuthenticationServiceName;

    private _authentication? : Authentication;

}
