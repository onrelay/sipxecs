import { TransferTypes } from "../defs/transferType";
import type { DialParameters } from "./dialParameters";
import type { SipxCall } from "./sipxCall";

export type TransferParameters =
    | {
        readonly type: typeof TransferTypes.Consult;
        readonly call: SipxCall;
    }
    | {
        readonly type: typeof TransferTypes.Direct;
        readonly dialParameters: DialParameters;
    };
