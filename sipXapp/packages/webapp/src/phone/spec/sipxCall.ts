import type { Observable, StateMachine } from "@dao/common";
import type { CallDirection } from "../defs/callDirection";
import type { SipxEndpoint } from "./sipxEndpoint";

export interface SipxCall extends StateMachine, Observable {

    readonly id: string;

    readonly direction: CallDirection;

    readonly video: boolean;

    readonly localEndpoint?: SipxEndpoint;

    readonly remoteEndpoints: SipxEndpoint[];
}
