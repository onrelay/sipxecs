import { Context } from "../types/context";

export interface Application  {

    start() : Promise<void>;

    isInitialized : boolean;

    readonly name : string;

    readonly context : Context;
}