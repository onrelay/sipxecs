
import { State } from "../spec/state";
import { StateMachine } from "../spec/stateMachine";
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

    async signal( method : string, params : any, error? : Error ) : Promise<State> {

        log.traceIn( "signal()", this.name, method );

        try {

            if( this._currentState == null ) {
                throw new Error( this.name + " has not been started" )
            }

            if( this.isFinished() ) {
                log.traceOut( "signal()", "ignored after finish",  this.name, method );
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

            await this.setCurrentState( nextState! );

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

   async setCurrentState( state : State ) : Promise<void> {

        log.traceIn( "setCurrentState()", "old state:", this.currentState() );

        try {

            if( this.currentState() === state ) {
                log.traceOut( "setCurrentState()", "no change");
                return;
            }

            if( this.isFinished() ) {
                log.traceOut( "setCurrentState()", "already finished" );
                return;
            }

            if( this.currentState() != null ) {

                await this.currentState()!.exit();
            }

            this._currentState = state;
            await state.enter();
            if( this._currentState === state ) {
                await this.notify( Observations.Update, state.name, this );
            }

            log.traceOut( "setCurrentState()", "new state:", this.currentState() );

        } catch (error) {

            log.warn("Error setting current state", error);

            throw new Error( (error as any).message );
        }
    }

    async start(): Promise<State> {

        log.traceIn( "start()", this.name );

        try {

            await this.setCurrentState( this.startState );

            log.traceOut( "start()", this.name, this.currentState()?.name );

            return this.currentState()!;

        } catch( error ) {

            log.warn( "Error starting state machine", this.name, error );

            throw new Error( (error as any).message );
        }
    }

    async finish( error?: Error ): Promise<State> {

        log.traceIn( "finish()", this.name, error );

        try {

            this.setError( error );

            await this.setCurrentState( this.finishState );

            log.traceOut( "finish()", this.name, this.currentState()?.name );

            return this.currentState()!;

        } catch( error ) {
            log.warn( "Error finishing state machine", this.name, error );
            throw error;
        }
    }

    error() : Error | undefined {
        return this._error
    }

    setError( error? : Error ) {
        this._error = error;
    }

    protected abstract readonly startState: AbstractState;

    protected abstract readonly finishState: AbstractState;

    readonly name : string;

    private _currentState? : State;

    private _error?  :  Error;
}
