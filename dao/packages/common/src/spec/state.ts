import { StateMachine } from "./stateMachine";

export interface State  {
    
    readonly stateMachine : StateMachine;

    readonly name : string;

    enter(): Promise<void>;

    exit(): Promise<void>;
}