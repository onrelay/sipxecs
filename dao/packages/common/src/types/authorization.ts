import { AuthorizationType } from "../defs/authorizationType";

export const NamespaceSeparator = ":";
export const ListSeparator = ",";
export const SingleWildcard = "*";
export const MultipleWildcard = "**";

/** Rules are evaluated in order. A {key} property value can supply comma-separated literal alternatives. */
export type Authorization = {

    readonly namespace : string;

    readonly authorizationTypes : readonly AuthorizationType[];
}