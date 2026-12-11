import { Service } from "@dao/common";

import { MediaManager } from "./mediaManager";

export interface StorageService extends Service {

    start() : Promise<void>;

    readonly mediaManager : MediaManager; 
}

