import { AbstractAction, AbstractState, log } from "@dao/common";
import type { RestRequestContext } from "./restRequestContext";

export const RestFilterActionStates = {
    Start: "Start",
    Finish: "Finish"
} as const;

export abstract class RestFilterAction extends AbstractAction<boolean> {

    private static StartState = class extends AbstractState {
        constructor( params: { name: string; action: RestFilterAction } ) {
            super( { name: params.name, stateMachine: params.action } );
            this.action = params.action;
        }

        protected override async onEnter(): Promise<void> {
            const { action } = this;
            log.traceIn( "RestFilterAction.StartState.onEnter()", action.name );
            try {
                action._passed = await action.passes( action.context );
                await action.finish();
            } catch( error ) {
                await action.finish( error as Error );
                throw error;
            } finally {
                log.traceOut( "RestFilterAction.StartState.onEnter()", action.name );
            }
        }

        private readonly action: RestFilterAction;
    }

    protected constructor( name: string, context: RestRequestContext ) {
        super( { name, sessionId: context.sessionId } );
        this.context = context;
        this.startState = new RestFilterAction.StartState( {
            name: RestFilterActionStates.Start,
            action: this
        } );
    }

    result(): boolean {
        return this._passed;
    }

    protected abstract passes( context: RestRequestContext ): Promise<boolean>;

    private _passed = false;

    readonly context: RestRequestContext;
    protected readonly startState: AbstractState;
}
