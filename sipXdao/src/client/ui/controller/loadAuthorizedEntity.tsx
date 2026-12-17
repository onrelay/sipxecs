import { useEffect, useRef, useState } from "react";
import { Authentication } from "@dao/authentication";
import { log, Observable, Observation, Observations, translate } from "@dao/common";
import { SipxClientApplication } from "../../application/sipxClientApplication";
import { LoadAuthorizedEntity, LoadAuthorizedEntityStates } from "../../application/action/loadAuthorizedEntity";
import { SipxButton } from "../component/sipxButton";

export type LoadAuthorizedEntityControllerProps = {
    application: SipxClientApplication;
    authentication: Authentication;
};

export function LoadAuthorizedEntityController( props: LoadAuthorizedEntityControllerProps ) {

    log.traceIn( "LoadAuthorizedEntityController()" );

    const [stateName, setStateName] = useState<string>();
    const action = useRef<LoadAuthorizedEntity>();

    useEffect( () => {
        log.traceIn( "LoadAuthorizedEntityController.useEffect()" );

        let cancelled = false;
        let loadAction: LoadAuthorizedEntity | undefined;
        const observer = {};

        const onNotify = async ( _observable: Observable, _observation: Observation, nextStateName?: string ): Promise<void> => {
            log.traceIn( "LoadAuthorizedEntityController.onNotify()", nextStateName );
            try {
                if( !cancelled ) {
                    setStateName( nextStateName );
                }
            } catch( error ) {
                log.warn( "Error handling entity load state", error );
                throw error;
            } finally {
                log.traceOut( "LoadAuthorizedEntityController.onNotify()" );
            }
        };

        const startLoad = async (): Promise<void> => {
            log.traceIn( "LoadAuthorizedEntityController.startLoad()" );
            try {
                loadAction = new LoadAuthorizedEntity( props.application, props.authentication );
                if( cancelled ) {
                    return;
                }

                action.current = loadAction;
                await loadAction.subscribe( {
                    observer,
                    observationFilter: [Observations.Update],
                    onNotify
                } );

                if( cancelled ) {
                    await loadAction.unsubscribe( observer );
                    return;
                }

                await loadAction.start();
                await loadAction.signal( "load", undefined );
            } catch( error ) {
                log.warn( "Error starting entity load", error );
                if( !cancelled ) {
                    setStateName( LoadAuthorizedEntityStates.Failed );
                }
            } finally {
                log.traceOut( "LoadAuthorizedEntityController.startLoad()" );
            }
        };

        setStateName( undefined );
        void startLoad();

        return () => {
            log.traceIn( "LoadAuthorizedEntityController.cleanup()" );
            try {
                cancelled = true;
                if( action.current === loadAction ) {
                    action.current = undefined;
                }
                if( loadAction != null ) {
                    void loadAction.unsubscribe( observer ).catch( error => {
                        log.warn( "Error unsubscribing from entity load", error );
                    } );
                }
            } catch( error ) {
                log.warn( "Error cleaning up entity load", error );
                throw error;
            } finally {
                log.traceOut( "LoadAuthorizedEntityController.cleanup()" );
                log.traceOut( "LoadAuthorizedEntityController.useEffect()" );
            }
        };
    }, [props.application, props.authentication] );

    const sendSignal = async ( name: string ): Promise<void> => {
        log.traceIn( "LoadAuthorizedEntityController.sendSignal()", name );
        try {
            await action.current?.signal( name, undefined );
        } catch( error ) {
            log.warn( "Error sending entity load signal", error );
        } finally {
            log.traceOut( "LoadAuthorizedEntityController.sendSignal()" );
        }
    };

    try {
        if( stateName === LoadAuthorizedEntityStates.Failed ) {
            return <div role="alert">
                <p>{translate( "profile.loadFailed", "sipxapp" )}</p>
                <SipxButton type="button" onClick={() => sendSignal( "retry" )}>{translate( "retry" )}</SipxButton>
            </div>;
        }

        return <p role="status">{translate( "profile.loading", "sipxapp" )}</p>;
    } catch( error ) {
        log.warn( "Error rendering entity load controller", error );
        throw error;
    } finally {
        log.traceOut( "LoadAuthorizedEntityController()" );
    }
}
