import { useEffect, useRef, useState } from "react";
import { authenticationServiceFactory, AuthenticatedEntity, AuthenticationCredentials } from "@dao/authentication";
import { log, Observable, Observation, Observations, translate } from "@dao/common";
import { AbstractLogin } from "../../authentication/action/abstractLogin";
import { MagicLinkLogin } from "../../authentication/action/magicLinkLogin";
import { SipxButton } from "../component/sipxButton";
import { SipxTextField } from "../component/sipxTextField";
import { SipxLoginDialog } from "../dialog/sipxLoginDialog";

export type LoginProps = {
    onAuthenticated: ( entity: AuthenticatedEntity ) => void;
};

export function Login( props: LoginProps ) {

    log.traceIn( "Login()" );

    const [loginStateName, setLoginStateName] = useState<string>();
    const [error, setError] = useState<string>();
    const [email, setEmail] = useState( "" );
    const loginAction = useRef<AbstractLogin>();

    useEffect( () => {

        log.traceIn( "Login.useEffect()" );

        let cancelled = false;
        let login: AbstractLogin | undefined;
        const observer = {};

        const onNotify = async ( _observable: Observable, _observation: Observation, stateName?: string ): Promise<void> => {
            log.traceIn( "Login.onNotify()", stateName );
            try {
                if( cancelled ) {
                    return;
                }

                setLoginStateName( stateName );

                if( stateName === "Finish" && login?.error() == null ) {
                    const entity = authenticationServiceFactory?.get().authenticatedEntity();
                    if( entity != null ) {
                        props.onAuthenticated( entity );
                    }
                    else {
                        setError( translate( "login.authenticationFailed", "sipx" ) );
                    }
                }
                else if( stateName === "Failed" || stateName === "Finish" ) {
                    log.warn( "Login failed", login?.error() );
                    setError( translate( "login.authenticationFailed", "sipx" ) );
                }
            } catch( error ) {
                log.warn( "Error handling login state", error );
                throw error;
            } finally {
                log.traceOut( "Login.onNotify()" );
            }
        };

        const startLogin = async (): Promise<void> => {
            log.traceIn( "Login.startLogin()" );
            try {
                login = await AbstractLogin.create();
                if( cancelled ) {
                    return;
                }

                loginAction.current = login;
                await login.subscribe( {
                    observer,
                    observationFilter: [Observations.Update],
                    onNotify: onNotify
                } );

                if( cancelled ) {
                    await login.unsubscribe( observer );
                    return;
                }
                await login.start();
            } catch( startupError ) {
                log.warn( "Error starting login", startupError );
                if( !cancelled ) {
                    setError( translate( "login.startupFailed", "sipx" ) );
                }
            } finally {
                log.traceOut( "Login.startLogin()" );
            }
        };

        try {
            setLoginStateName( undefined );
            setError( undefined );
            void startLogin();
        } catch( error ) {
            log.warn( "Error setting up login", error );
            throw error;
        } 

        return () => {
            log.traceIn( "Login.return()" );
            try {
                cancelled = true;

                if( loginAction.current === login ) {
                    loginAction.current = undefined;
                }
                if( login != null ) {
                    void login.unsubscribe( observer ).catch( error => {
                        log.warn( "Error unsubscribing from login", error );
                    } );
                }
            } catch( error ) {
                log.warn( "Error cleaning up login", error );
                throw error;
            } finally {
                log.traceOut( "Login.return()" );
            }
                                        
            log.traceOut( "Login.useEffect()" );
        };
    }, [props.onAuthenticated] );

    const sendSignal = async ( name: string, params?: AuthenticationCredentials | string ): Promise<void> => {
        log.traceIn( "Login.sendSignal()", name );
        try {
            setError( undefined );
            await loginAction.current?.signal( name, params );
        } catch( loginError ) {
            log.warn( "Error sending login signal", loginError );
            const key = name === "submitPin" ? "login.pinVerificationFailed" : "login.authenticationFailed";
            setError( translate( key, "sipx" ) );
        } finally {
            log.traceOut( "Login.sendSignal()" );
        }
    };

    function close(): void {
        log.traceIn( "Login.close()" );
        try {
        } catch( error ) {
            log.warn( "Error closing login", error );
            throw error;
        } finally {
            log.traceOut( "Login.close()" );
        }
    }

    try {
    if( loginStateName === "Failed" ) {
        return <div role="alert">{error}<button type="button" onClick={() => sendSignal( "retry" )}>{translate( "retry" )}</button></div>;
    }
    if( loginStateName === "Finish" ) {
        return <p role="alert">{error}</p>;
    }
    if( loginStateName == null && error != null ) {
        return <p role="alert">{error}</p>;
    }
    if( loginStateName == null ) {
        return <p role="status">{translate( "login.starting", "sipx" )}</p>;
    }

    if( loginStateName === "WaitingForMagicLink" ) {
        return <p role="status">{translate( "login.checkEmail", "sipx" )}</p>;
    }

    if( loginAction.current instanceof MagicLinkLogin && loginStateName !== "WaitingForPin" ) {
        return <form onSubmit={event => {
            event.preventDefault();
            void sendSignal( "submitCredentials", { email } );
        }}>
            <SipxTextField label={translate( "login.email", "sipx" ) ?? ""} value={email} onChange={setEmail} autoComplete="email" disabled={loginStateName === "Authenticating"} />
            {error != null && <p role="alert">{error}</p>}
            <SipxButton type="submit" disabled={loginStateName === "Authenticating"}>{translate( "login.sendSignInLink", "sipx" )}</SipxButton>
        </form>;
    }
    return <SipxLoginDialog
        open={true}
        secondFactor={loginStateName === "WaitingForPin"}
        error={error}
        busy={loginStateName === "Authenticating"}
        onCredentials={( username, password ) => sendSignal( "submitCredentials", { username, password } )}
        onSecondFactor={pin => sendSignal( "submitPin", pin )}
        onClose={close}
    />;
    } catch( error ) {
        log.warn( "Error rendering login", error );
        throw error;
    } finally {
        log.traceOut( "Login()" );
    }
}