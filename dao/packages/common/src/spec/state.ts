import { StateMachine } from "./stateMachine";
import type { Signal } from "../types/signal";

export interface State  {
    
    readonly stateMachine : StateMachine;

    readonly name : string;

    readonly ignored?: readonly Signal[];

    enter( params?: any ): Promise<State | void>;

    exit(): Promise<void>;
}