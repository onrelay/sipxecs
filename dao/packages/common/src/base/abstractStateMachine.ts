
import { State } from "../spec/state";
import { StateMachine } from "../spec/stateMachine";
import type { Signal } from "../types/signal";
import { AbstractState } from "./abstractState";
import { AbstractObservable } from "./abstractObservable";
import { Monitor } from "../types/monitor";
import { Observation } from "../defs/observations";
import { Observations } from "../defs/observations";
import { log } from "./abstractApplication";

export abstract class AbstractStateMachine extends AbstractObservable implements StateMachine {

    constructor( params: { 
        name : string } ) {

        super();

        log.traceInOut( "constructor()", params.name );

        this.name = params.name;
    }

    async signal( method : Signal, params : any, error? : Error ) : Promise<State> {
        return this.signalQueue( () => this.dispatchSignal( method, params, error ) );
    }

    private async signalQueue( dispatch: () => Promise<State> ): Promise<State> {
        const previousSignal = this.signalCompleted;
        let releaseSignal!: () => void;
        this.signalCompleted = new Promise<void>( resolve => {
            releaseSignal = resolve;
        } );
        await previousSignal;
        try {
            return await dispatch();
        } finally {
            releaseSignal();
        }
    }

    private async dispatchSignal( method: Signal, params: any, error?: Error ): Promise<State> {
        try {

            log.traceIn( "signal()", this.name, method );

            if( method === "start" || method === "finish" ) {
                if( method === "finish" ) {
                    this.setError( error );
                }
                await this.changeState( method === "start" ? this.startState : this.finishState, params );
                log.traceOut( "signal()", this.name, this._currentState!.name );
                return this._currentState!;
            }

            if( this._currentState == null ) {
                throw new Error( this.name + " has not been started" )
            }

            if( this.isFinished() ) {
                log.traceOut( "signal()", "ignored after finish",  this.name, method );
                return this._currentState;
            }

            if( this._currentState.ignored?.includes( method ) ) {
                log.traceOut( "signal()", "ignored by state", this.name, this._currentState.name, method );
                return this._currentState;
            }

            if( !Object.keys( this._currentState ).includes( method ) ) {

                log.traceOut( "signal()", "not handled", this.name, this._currentState .name );
                return this._currentState;
            }

            this.setError( error );

            const nextState = await (this._currentState as any)[method]( params ) as State | null | undefined;

            if( nextState == null ) {
                log.traceOut( "signal()", "noop", this.name, this._currentState .name );
                return this._currentState;
            }

            await this.changeState( nextState, params );

            log.traceOut( "signal()", this.name, this._currentState .name );

            return this._currentState ;

        } catch (error) {

            log.warn("Error signaling state machine", error);

            throw new Error( (error as any).message );
        }

    }
    
    currentState() : State | undefined {

        return this._currentState;
    }

    currentStateName() : string | undefined {

        return this._currentState?.name;
    }

    isStarted() : boolean {

        return this._currentState != null;
    }

    isFinished() : boolean {

        return this._currentState === this.finishState;
    }

    protected async monitor( _monitor: Monitor, _observationFilter?: Observation[], _objectIdsFilter?: string[] ) : Promise<void> {
    }

    protected async release( _observationFilter?: Observation[], _objectIdsFilter?: string[] ) : Promise<void> {
    }

    private async changeState( state : State, params?: any ) : Promise<void> {

        log.traceIn( "changeState()", this.name, "old state:", this.currentState()?.name );

        try {

            let nextState: State | void = state;
            while( nextState != null ) {
                if( this.currentState() === nextState ) {
                    log.traceOut( "changeState()", "no change" );
                    return;
                }

                if( this.isFinished() ) {
                    log.traceOut( "changeState()", "already finished" );
                    return;
                }

                if( this.currentState() != null ) {
                    await this.currentState()!.exit();
                }

                this._currentState = nextState;
                try {
                    nextState = await this._currentState.enter( params );
                } catch( error ) {
                    const recoveryState = this.stateEntryFailed( error );
                    try {
                        await this.changeState( recoveryState );
                    } catch( recoveryError ) {
                        log.warn( "Error recovering from state entry failure", this.name, recoveryError );
                    }
                    throw error;
                }
            }
            await this.notify( Observations.Update, this._currentState!.name, this );
            log.traceOut( "changeState()", this.name, "new state:", this.currentState()?.name );

        } catch (error) {

            log.warn("Error setting current state", error);

            throw new Error( (error as any).message );
        }
    }

    protected stateEntryFailed( error: unknown ): State {
        throw error;
    }

    async start( params?: any ): Promise<State> {
        return this.signal( "start", params );
    }

    async finish( params?: any, error?: Error ): Promise<State> {
        return this.signal( "finish", params, error );
    }

    error() : Error | undefined {
        return this._error
    }

    protected setError( error? : Error ) {
        this._error = error;
    }

    protected abstract readonly startState: AbstractState;

    protected abstract readonly finishState: AbstractState;

    readonly name : string;

    private _currentState? : State;

    private _error?  :  Error;

    // Completion gates never reject. Do not await a same-machine signal from inside its dispatch.
    private signalCompleted: Promise<void> = Promise.resolve();
}
