
import { State } from "../spec/state";
import { StateMachine } from "../spec/stateMachine";
import type { Signal } from "../types/signal";
import { log } from "./abstractApplication";

export abstract class AbstractState implements State {

    constructor( params: { 
        name : string,
        stateMachine : StateMachine } )  {

        log.traceInOut( "constructor()", params.name, params.stateMachine.name );

        this.name = params.name;

        this.stateMachine = params.stateMachine;
    }

    protected async onEnter( params?: any ) : Promise<State | void> {
        log.traceInOut( "onEnter()", this.name );
    }

    protected async onExit() : Promise<void> {
        log.traceInOut( "onExit()", this.name );
    }

    async enter( params?: any ) : Promise<State | void> {
        return this.onEnter( params );
    }

    async exit() : Promise<void> {
        await this.onExit();
    }

    readonly name : string;

    // Applied by signal dispatch; direct handler calls bypass this list.
    readonly ignored: readonly Signal[] = [];

    readonly stateMachine : StateMachine;
}
