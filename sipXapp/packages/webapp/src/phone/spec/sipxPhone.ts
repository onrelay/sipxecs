import type { Observable } from "@dao/common";
import type { SipxEndpoint } from "./sipxEndpoint";

export interface SipxPhone extends Observable {

    readonly endpoints: ReadonlyMap<string, SipxEndpoint>;
}
