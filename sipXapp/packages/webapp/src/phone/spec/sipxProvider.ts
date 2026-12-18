import type { Observable } from "@dao/common";
import type { SipxCall } from "./sipxCall";

export interface SipxProvider extends Observable {

    readonly calls: ReadonlyMap<string, SipxCall>;
}
