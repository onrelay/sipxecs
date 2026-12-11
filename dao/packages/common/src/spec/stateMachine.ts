import { State } from "./state";

export interface StateMachine  {

    signal( method : string, params : any, error? : Error ) : Promise<State>;

    setCurrentState( state : State ) : Promise<void>;

    currentState() : State | undefined;

    currentStateName() : string | undefined;

    readonly name : string;

    start(): Promise<State>;

    finish( error?: Error ): Promise<State>;
}