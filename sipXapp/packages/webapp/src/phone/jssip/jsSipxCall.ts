import { AbstractSipxCall } from "../base/abstractSipxCall";
import { CallStates } from "../defs/callState";

export class JsSipxCall extends AbstractSipxCall {

    protected static JsStartState = class extends AbstractSipxCall.StartState {
    }

    protected static JsIdleState = class extends AbstractSipxCall.IdleState {
    }

    protected static JsDialingState = class extends AbstractSipxCall.DialingState {
        protected override async onEnter(): Promise<void> {
            log.traceIn( "JsSipxCall.Dialing.onEnter()", this.call.id );
            try {
                throw new Error( "JsSIP dialing is not implemented" );
            } catch( error ) {
                log.warn( "Error dialing JsSIP call", this.call.id, error );
                throw error;
            } finally {
                log.traceOut( "JsSipxCall.Dialing.onEnter()", this.call.id );
            }
        }
    }

    protected static JsAlertingState = class extends AbstractSipxCall.AlertingState {
    }

    protected static JsRingingState = class extends AbstractSipxCall.RingingState {
    }

    protected static JsAnsweringState = class extends AbstractSipxCall.AnsweringState {
    }

    protected static JsConnectedState = class extends AbstractSipxCall.ConnectedState {
    }

    protected static JsHeldState = class extends AbstractSipxCall.HeldState {
    }

    protected static JsTransferringState = class extends AbstractSipxCall.TransferringState {
    }

    protected static JsDisconnectedState = class extends AbstractSipxCall.DisconnectedState {
    }

    protected static JsTransferredState = class extends AbstractSipxCall.TransferredState {
    }

    protected static JsFinishState = class extends AbstractSipxCall.FinishState {
    }

    protected readonly startState: AbstractState = new JsSipxCall.JsStartState( CallStates.Start, this );
    protected readonly idleState: AbstractState = new JsSipxCall.JsIdleState( CallStates.Idle, this );
    protected readonly dialingState: AbstractState = new JsSipxCall.JsDialingState( CallStates.Dialing, this );
    protected readonly alertingState: AbstractState = new JsSipxCall.JsAlertingState( CallStates.Alerting, this );
    protected readonly ringingState: AbstractState = new JsSipxCall.JsRingingState( CallStates.Ringing, this );
    protected readonly answeringState: AbstractState = new JsSipxCall.JsAnsweringState( CallStates.Answering, this );
    protected readonly connectedState: AbstractState = new JsSipxCall.JsConnectedState( CallStates.Connected, this );
    protected readonly heldState: AbstractState = new JsSipxCall.JsHeldState( CallStates.Held, this );
    protected readonly transferringState: AbstractState = new JsSipxCall.JsTransferringState( CallStates.Transferring, this );
    protected readonly transferredState: AbstractState = new JsSipxCall.JsTransferredState( CallStates.Transferred, this );
    protected readonly disconnectedState: AbstractState = new JsSipxCall.JsDisconnectedState( CallStates.Disconnected, this );
    protected readonly finishState: AbstractState = new JsSipxCall.JsFinishState( CallStates.Finish, this );
}
import { log } from "@dao/common";
import type { AbstractState } from "@dao/common";
