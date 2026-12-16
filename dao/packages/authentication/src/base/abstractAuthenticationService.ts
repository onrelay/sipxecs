import { AbstractService, Context, Environments, Logger, LoggerFactory, Monitor, Observation, Observations } from "@dao/common";
import { AuthorizationManager, authorizationServiceFactory, GenericAuthorizationManager } from "@dao/authorization";
import { AuthenticationService, AuthenticationServiceName } from "../spec/authenticationService";
import { AuthenticatedEntity } from "../types/authenticatedEntity";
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
        await this.setAuthenticatedEntity( undefined );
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

    authenticatedEntity() : AuthenticatedEntity | undefined {
        return this._authenticatedEntity;
    }

    protected async setAuthenticatedEntity( authenticatedEntity?: AuthenticatedEntity ) : Promise<void> {
        log.traceIn( "setAuthenticatedEntity()" );
        try {
            this._authenticatedEntity = authenticatedEntity;
            this.updateAuthorizations();
            await this.notify( Observations.Update, undefined, authenticatedEntity );
        } catch( error ) {
            log.warn( "Error updating authenticated entity", error );
            throw error;
        } finally {
            log.traceOut( "setAuthenticatedEntity()" );
        }
    }


    // The authorization service holds the authorizations of the currently authenticated entity.
    protected updateAuthorizations() : void {

        const authorizationManagers = [] as AuthorizationManager[];

        if( this._authenticatedEntity?.authorizations != null ) {

            for( const authorization of this._authenticatedEntity.authorizations ) {

                authorizationManagers.push( new GenericAuthorizationManager( authorization ));
            }
        }

        authorizationServiceFactory.get()?.updateAuthorizationManagers(
            authorizationManagers );
    }

    abstract login(
        _authenticationMethod : AuthenticationMethod,
        _authenticationCredentials : AuthenticationCredentials,
        _onNotify : ( authenticatedEntity? : AuthenticatedEntity, sessionId? : AuthenticationSessionId ) => Promise<void>,
        _clientSessionId: string
    ) : Promise<void>;

    abstract logout() : Promise<void>;

    isRunning = false;

    readonly name = AuthenticationServiceName;

    private _authenticatedEntity? : AuthenticatedEntity;

}
