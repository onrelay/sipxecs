import { Monitor } from "../types/monitor";
import { Observation } from "../defs/observations";
import { AbstractObservable } from "../base/abstractObservable";
import { Context } from "../types/context";
import { Service } from "../spec/service";


export abstract class AbstractService extends AbstractObservable implements Service {

    constructor( context : Context ) {

        super();

        this.context = context;
    }

    async restart() : Promise<void> {
        
        try {

            await this.stop();

            await this.start();

        } catch (error) {

            throw new Error( (error as any).message );
        }
    }

    async start() : Promise<void> {

        try {

            await this.onStart();

            this.isRunning = true;

        } catch (error) {

            throw new Error( (error as any).message );
        }
    }

    async stop() : Promise<void> {

        try {

            await this.onStop();

            this.isRunning = false;

        } catch (error) {

            throw new Error( (error as any).message );
        }
    }
        
    protected abstract onStart() : Promise<void>;

    protected abstract onStop() : Promise<void>;

    protected async monitor( newMonitor : Monitor ): Promise<void> {}
 
    protected async release(observationFilter?: Observation[], objectIdsFilter?: string[]): Promise<void> {}

    abstract readonly name : string;

    abstract isRunning : boolean;

    readonly context : Context;
}
