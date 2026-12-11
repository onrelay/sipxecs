import {
    AbstractService,
    Context,
    Monitor,
    Observation,
} from "@dao/common";
import { MediaManager } from "../spec/mediaManager";
import { StorageService } from "../spec/storageService";

export class StorageServiceImpl extends AbstractService implements StorageService {

    constructor( context : Context, mediaManager : MediaManager ) {

        super( context );

        //log.traceInOut("constructor()", target ); 

        try {

            this.mediaManager = mediaManager;

        } catch (error) {
            console.warn("constructor()", "Error constructing storage service", error);

            throw new Error( (error as any).message );
        }
    }

    protected async onStart() : Promise<void> {
        await this.mediaManager.init();
    }

    protected async onStop() : Promise<void> {
    }

    protected async monitor( newMonitor : Monitor ): Promise<void> {}

    protected async release(observationFilter?: Observation[], objectIdsFilter?: string[]): Promise<void> {}

    isRunning = false;

    readonly name = "storage";

    readonly mediaManager : MediaManager; 

}
