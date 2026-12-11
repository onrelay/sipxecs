import { Context } from "../types/context";
import { Observable } from "./observable";

export interface Service extends Observable {

    start() : Promise<void>;

    stop() : Promise<void>;

    restart() : Promise<void>;

    isRunning : boolean;

    readonly name : string;

    readonly context : Context;
}