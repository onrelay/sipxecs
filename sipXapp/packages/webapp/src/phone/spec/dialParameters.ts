import type { CallDirection } from "../defs/callDirection";
import type { SipxEndpoint } from "./sipxEndpoint";

export interface DialParameters {

    readonly direction: CallDirection;

    readonly localEndpoint: SipxEndpoint;

    readonly remoteEndpoints?: readonly SipxEndpoint[];

    readonly video?: boolean;
}
