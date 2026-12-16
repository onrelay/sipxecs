import { useEffect, useRef, useState } from "react";
import { AuthenticatedEntity } from "@dao/authentication";
import { log, Observable, Observation, Observations, translate } from "@dao/common";
import { SipxClientApplication } from "../../application/sipxClientApplication";
import { LoadCurrentEntity, LoadCurrentEntityStates } from "../../application/action/loadCurrentEntity";
import { SipxButton } from "../component/sipxButton";

export type LoadCurrentEntityControllerProps = {
    application: SipxClientApplication;
    authenticatedEntity: AuthenticatedEntity;
};

export function LoadCurrentEntityController( props: LoadCurrentEntityControllerProps ) {

    log.traceIn( "LoadCurrentEntityController()" );

    const [stateName, setStateName] = useState<string>();
    const action = useRef<LoadCurrentEntity>();

    useEffect( () => {
        log.traceIn( "LoadCurrentEntityController.useEffect()" );

        let cancelled = false;
        let loadAction: LoadCurrentEntity | undefined;
        const observer = {};

        const onNotify = async ( _observable: Observable, _observation: Observation, nextStateName?: string ): Promise<void> => {
            log.traceIn( "LoadCurrentEntityController.onNotify()", nextStateName );
            try {
                if( !cancelled ) {
                    setStateName( nextStateName );
                }
            } catch( error ) {
                log.warn( "Error handling entity load state", error );
                throw error;
            } finally {
                log.traceOut( "LoadCurrentEntityController.onNotify()" );
            }
        };

        const startLoad = async (): Promise<void> => {
            log.traceIn( "LoadCurrentEntityController.startLoad()" );
            try {
                loadAction = new LoadCurrentEntity( props.application, props.authenticatedEntity );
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
                    setStateName( LoadCurrentEntityStates.Failed );
                }
            } finally {
                log.traceOut( "LoadCurrentEntityController.startLoad()" );
            }
        };

        setStateName( undefined );
        void startLoad();

        return () => {
            log.traceIn( "LoadCurrentEntityController.cleanup()" );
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
                log.traceOut( "LoadCurrentEntityController.cleanup()" );
                log.traceOut( "LoadCurrentEntityController.useEffect()" );
            }
        };
    }, [props.application, props.authenticatedEntity] );

    const sendSignal = async ( name: string ): Promise<void> => {
        log.traceIn( "LoadCurrentEntityController.sendSignal()", name );
        try {
            await action.current?.signal( name, undefined );
        } catch( error ) {
            log.warn( "Error sending entity load signal", error );
        } finally {
            log.traceOut( "LoadCurrentEntityController.sendSignal()" );
        }
    };

    try {
        if( stateName === LoadCurrentEntityStates.Failed ) {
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
        log.traceOut( "LoadCurrentEntityController()" );
    }
}
