
import { State } from "../spec/state";
import { StateMachine } from "../spec/stateMachine";
import { log } from "./abstractApplication";

export abstract class AbstractState implements State {

    constructor( params: { 
        name : string,
        stateMachine : StateMachine } )  {

        log.traceInOut( "constructor()", params.name, params.stateMachine.name );

        this.name = params.name;

        this.stateMachine = params.stateMachine;
    }

    protected async onEnter() : Promise<void> {
        log.traceInOut( "onEnter()", this.name );
    }

    protected async onExit() : Promise<void> {
        log.traceInOut( "onExit()", this.name );
    }

    async enter() : Promise<void> {
        await this.onEnter();
    }

    async exit() : Promise<void> {
        await this.onExit();
    }

    readonly name : string;

    readonly stateMachine : StateMachine;
}

