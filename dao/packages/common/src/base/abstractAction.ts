import { AllSessions } from "../impl/serviceFactory";
import { Observation } from "../defs/observations";
import { Observations } from "../defs/observations";
import { Monitor } from "../types/monitor";
import { AbstractState } from "./abstractState";
import { AbstractStateMachine } from "./abstractStateMachine";

export abstract class AbstractAction<Result = void> extends AbstractStateMachine {

    private static FinishState = class extends AbstractState {
    }

    protected constructor( params: {
        name: string;
        sessionId?: string;
    } ) {
        super( params );
        this.sessionId = params.sessionId ?? AllSessions;
        this.finishState = new AbstractAction.FinishState( {
            name: "Finish",
            stateMachine: this
        } );
    }

    async execute( onNotify?: Monitor["onNotify"] ): Promise<Result> {
        const observer = {};
        let resolveFinished: () => void;
        let rejectFinished: ( error: unknown ) => void;
        const finished = new Promise<void>( ( resolve, reject ) => {
            resolveFinished = resolve;
            rejectFinished = reject;
        } );
        const execution = {
            resolve: () => resolveFinished(),
            reject: ( error: unknown ) => rejectFinished( error )
        };

        await this.subscribe( {
            observer,
            observationFilter: [Observations.Update],
            onNotify: async (
                observable,
                observation: Observation,
                stateName,
                object
            ) => {
                await onNotify?.( observable, observation, stateName, object );
            }
        } );

        try {
            if( this.isFinished() ) {
                const error = this.error();
                if( error != null ) {
                    throw error;
                }
                return this.result();
            }

            this.executions.add( execution );
            await Promise.race( [
                this.start(),
                finished
            ] );
            await finished;
            return this.result();
        } finally {
            this.executions.delete( execution );
            await this.unsubscribe( observer );
        }
    }

    override async notify( observation: Observation, objectId?: string, object?: object ): Promise<void> {
        try {
            await super.notify( observation, objectId, object );
        } catch( error ) {
            for( const execution of this.executions ) {
                execution.reject( error );
            }
            throw error;
        }

        if( observation === Observations.Update && objectId === this.finishState.name && this.isFinished() ) {
            const error = this.error();
            for( const execution of this.executions ) {
                if( error == null ) {
                    execution.resolve();
                } else {
                    execution.reject( error );
                }
            }
        }
    }

    readonly sessionId: string;

    protected readonly finishState: AbstractState;

    private readonly executions = new Set<{
        resolve: () => void;
        reject: ( error: unknown ) => void;
    }>();

    abstract result(): Result;
}
