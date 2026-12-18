import { AbstractState, AbstractStateMachine, UniqueId, log, type Signal, type State } from "@dao/common";
import type { CallDirection } from "../defs/callDirection";
import { CallDirections } from "../defs/callDirection";
import type { DialParameters } from "../spec/dialParameters";
import type { CallParameters } from "../spec/callParameters";
import type { SipxCall } from "../spec/sipxCall";
import type { SipxEndpoint } from "../spec/sipxEndpoint";
import type { TransferParameters } from "../spec/transferParameters";

export abstract class AbstractSipxCall extends AbstractStateMachine implements SipxCall {

    static BaseState = class extends AbstractState {
        constructor( name: string, protected readonly call: AbstractSipxCall ) {
            super( { name, stateMachine: call } );
            log.traceInOut( "SipxCall.BaseState.constructor()", call.id, name );
        }

        disconnected = async (): Promise<AbstractState> => {
            log.traceIn( "SipxCall.disconnected()", this.call.id, this.name );
            try {
                return this.call.disconnectedState;
            } catch( error ) {
                log.warn( "Error handling call disconnection", this.call.id, error );
                throw error;
            } finally {
                log.traceOut( "SipxCall.disconnected()", this.call.id, this.name );
            }
        };

        connected = async (): Promise<AbstractState> => {
            log.traceIn( "SipxCall.connected()", this.call.id, this.call.currentStateName() );
            try {
                return this.call.connectedState;
            } catch( error ) {
                log.warn( "Error connecting call", this.call.id, error );
                throw error;
            } finally {
                log.traceOut( "SipxCall.connected()", this.call.id, this.call.currentStateName() );
            }
        };

        override async enter( params?: any ): Promise<State | void> {
            log.traceIn( "SipxCall.enter()", this.call.id, this.name );
            try {
                return await this.onEnter( params );
            } catch( error ) {
                log.warn( "Error entering call state", this.call.id, this.name, error );
                throw error;
            } finally {
                log.traceOut( "SipxCall.enter()", this.call.id, this.name );
            }
        }
    }

    static StartState = class extends AbstractSipxCall.BaseState {
        constructor( name: string, call: AbstractSipxCall ) {
            super( name, call );
        }

        protected override async onEnter(): Promise<AbstractState> {
            log.traceIn( "SipxCall.Start.onEnter()", this.call.id );
            try {
                return this.call.direction === CallDirections.Incoming
                    ? this.call.ringingState
                    : this.call.idleState;
            } catch( error ) {
                log.warn( "Error starting call", this.call.id, error );
                throw error;
            } finally {
                log.traceOut( "SipxCall.Start.onEnter()", this.call.id );
            }

        }

        override readonly ignored: readonly Signal[] = ["disconnected","connected"];
    }

    protected override stateEntryFailed( error: unknown ): AbstractState {
        this.setError( error instanceof Error ? error : new Error( String( error ) ) );
        return this.disconnectedState;
    }

    static IdleState = class extends AbstractSipxCall.BaseState {
        constructor( name: string, call: AbstractSipxCall ) {
            super( name, call );
        }

        dial = async ( params: DialParameters ): Promise<AbstractState> => {
            log.traceIn( "SipxCall.Idle.dial()", this.call.id );
            try {
                if( params.direction !== CallDirections.Outgoing ) {
                    throw new Error( "Dial requires an outgoing call" );
                }
                const remoteEndpoints = [...( params.remoteEndpoints ?? [] )];
                this.call.localEndpoint = params.localEndpoint;
                this.call.video = params.video ?? false;
                this.call.remoteEndpoints.splice( 0, this.call.remoteEndpoints.length, ...remoteEndpoints );
                return this.call.dialingState;
            } catch( error ) {
                log.warn( "Error preparing outgoing call", this.call.id, error );
                throw error;
            } finally {
                log.traceOut( "SipxCall.Idle.dial()", this.call.id );
            }
        };

        override readonly ignored: readonly Signal[] = ["disconnected","connected"];
    }

    static DialingState = class extends AbstractSipxCall.BaseState {
        constructor( name: string, call: AbstractSipxCall ) {
            super( name, call );
        }

        alerting = async (): Promise<AbstractState> => {
            log.traceIn( "SipxCall.Dialing.alerting()", this.call.id );
            try {
                return this.call.alertingState;
            } catch( error ) {
                log.warn( "Error handling outgoing call alerting", this.call.id, error );
                throw error;
            } finally {
                log.traceOut( "SipxCall.Dialing.alerting()", this.call.id );
            }
        };
    }

    static AlertingState = class extends AbstractSipxCall.BaseState {
        constructor( name: string, call: AbstractSipxCall ) {
            super( name, call );
        }
    }

    static RingingState = class extends AbstractSipxCall.BaseState {
        constructor( name: string, call: AbstractSipxCall ) {
            super( name, call );
        }

        answer = async (): Promise<AbstractState> => {
            log.traceIn( "SipxCall.Ringing.answer()", this.call.id );
            try {
                return this.call.answeringState;
            } catch( error ) {
                log.warn( "Error answering call", this.call.id, error );
                throw error;
            } finally {
                log.traceOut( "SipxCall.Ringing.answer()", this.call.id );
            }
        };
    }

    static AnsweringState = class extends AbstractSipxCall.BaseState {
        constructor( name: string, call: AbstractSipxCall ) {
            super( name, call );
        }
    }

    static InCallState = class extends AbstractSipxCall.BaseState {
        constructor( name: string, call: AbstractSipxCall ) {
            super( name, call );
        }

        transfer = async ( params: TransferParameters ): Promise<AbstractState> => {
            log.traceIn( "SipxCall.transfer()", this.call.id, params.type );
            try {
                this.call.transferParameters = params;
                this.call.transferReturnState = this;
                return this.call.transferringState;
            } catch( error ) {
                log.warn( "Error preparing call transfer", this.call.id, params.type, error );
                throw error;
            } finally {
                log.traceOut( "SipxCall.transfer()", this.call.id, params.type );
            }
        };
    }

    static ConnectedState = class extends AbstractSipxCall.InCallState {
        constructor( name: string, call: AbstractSipxCall ) {
            super( name, call );
        }

        held = async (): Promise<AbstractState> => {
            log.traceIn( "SipxCall.Connected.held()", this.call.id );
            try {
                return this.call.heldState;
            } catch( error ) {
                log.warn( "Error handling held call", this.call.id, error );
                throw error;
            } finally {
                log.traceOut( "SipxCall.Connected.held()", this.call.id );
            }
        };

        override readonly ignored: readonly Signal[] = ["connected"];
    }

    static HeldState = class extends AbstractSipxCall.InCallState {
        constructor( name: string, call: AbstractSipxCall ) {
            super( name, call );
        }

    }

    static TransferringState = class extends AbstractSipxCall.BaseState {
        constructor( name: string, call: AbstractSipxCall ) {
            super( name, call );
        }

        transferred = async (): Promise<AbstractState> => {
            log.traceIn( "SipxCall.Transferring.transferred()", this.call.id, this.call.transferParameters?.type );
            try {
                this.call.transferReturnState = undefined;
                return this.call.transferredState;
            } catch( error ) {
                log.warn( "Error handling completed transfer", this.call.id, error );
                throw error;
            } finally {
                log.traceOut( "SipxCall.Transferring.transferred()", this.call.id );
            }
        };

        transferFailed = async (): Promise<AbstractState> => {
            log.traceIn( "SipxCall.Transferring.transferFailed()", this.call.id, this.call.transferParameters?.type );
            try {
                const returnState = this.call.transferReturnState;
                if( returnState == null ) {
                    throw new Error( "Transfer has no previous call state" );
                }
                log.warn( "Call transfer failed", this.call.id, this.call.transferParameters?.type, this.call.error() );
                this.call.transferParameters = undefined;
                this.call.transferReturnState = undefined;
                return returnState;
            } catch( error ) {
                log.warn( "Error handling call transfer failure", this.call.id, error );
                throw error;
            } finally {
                log.traceOut( "SipxCall.Transferring.transferFailed()", this.call.id );
            }
        };

        override readonly ignored: readonly Signal[] = ["connected"];
    }

    static DisconnectedState = class extends AbstractSipxCall.BaseState {
        constructor( name: string, call: AbstractSipxCall ) {
            super( name, call );
        }

        override readonly ignored: readonly Signal[] = ["connected", "disconnected"];
    }

    static TransferredState = class extends AbstractSipxCall.DisconnectedState {
    }

    static FinishState = class extends AbstractSipxCall.BaseState {
        constructor( name: string, call: AbstractSipxCall ) {
            super( name, call );
        }

        override readonly ignored: readonly Signal[] = ["connected", "disconnected"];
    }

    constructor( params: CallParameters ) {
        super( { name: "sipxCall" } );
        log.traceIn( "SipxCall.constructor()" );
        try {
            this.id = UniqueId.get();
            this.callDirection = params.direction;
            if( params.direction === CallDirections.Incoming ) {
                this.localEndpoint = params.localEndpoint;
                this.video = params.video ?? false;
                this.remoteEndpoints.push( params.remoteEndpoint );
            }
        } catch( error ) {
            log.warn( "Error constructing call", error );
            throw error;
        } finally {
            log.traceOut( "SipxCall.constructor()" );
        }
    }

    readonly id: string;

    get direction(): CallDirection {
        log.traceInOut( "SipxCall.direction()", this.id );
        return this.callDirection;
    }

    localEndpoint?: SipxEndpoint;

    video = false;

    readonly remoteEndpoints: SipxEndpoint[] = [];

    private readonly callDirection: CallDirection;
    protected transferParameters?: TransferParameters;
    private transferReturnState?: AbstractState;

    protected abstract readonly startState: AbstractState;

    protected abstract readonly finishState: AbstractState;

    protected abstract readonly idleState: AbstractState;
    protected abstract readonly dialingState: AbstractState;
    protected abstract readonly alertingState: AbstractState;
    protected abstract readonly ringingState: AbstractState;
    protected abstract readonly answeringState: AbstractState;
    protected abstract readonly connectedState: AbstractState;
    protected abstract readonly heldState: AbstractState;
    protected abstract readonly transferringState: AbstractState;
    protected abstract readonly transferredState: AbstractState;
    protected abstract readonly disconnectedState: AbstractState;
}
