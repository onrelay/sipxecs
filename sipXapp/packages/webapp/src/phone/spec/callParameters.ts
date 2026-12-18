import { CallDirections } from "../defs/callDirection";
import type { SipxEndpoint } from "./sipxEndpoint";

export type CallParameters =
    | {
        readonly direction: typeof CallDirections.Outgoing;
    }
    | {
        readonly direction: typeof CallDirections.Incoming;
        readonly localEndpoint: SipxEndpoint;
        readonly remoteEndpoint: SipxEndpoint;
        readonly video?: boolean;
    };
