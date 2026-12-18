import { State } from "./state";
import type { Signal } from "../types/signal";

export interface StateMachine  {

    signal( method : Signal, params : any, error? : Error ) : Promise<State>;

    currentState() : State | undefined;

    currentStateName() : string | undefined;

    readonly name : string;

    start( params?: any ): Promise<State>;

    finish( params?: any, error?: Error ): Promise<State>;
}