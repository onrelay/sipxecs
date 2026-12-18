import { AbstractObservable, log } from "@dao/common";
import type { Monitor, Observation } from "@dao/common";
import type { SipxCall } from "../spec/sipxCall";
import type { SipxProvider } from "../spec/sipxProvider";

export abstract class AbstractSipxProvider extends AbstractObservable implements SipxProvider {

    readonly calls: ReadonlyMap<string, SipxCall> = new Map<string, SipxCall>();

    protected async monitor( _monitor: Monitor, _observationFilter?: Observation[], _objectIdsFilter?: string[] ): Promise<void> {
        log.traceInOut( "SipxProvider.monitor()" );
    }

    protected async release( _observationFilter?: Observation[], _objectIdsFilter?: string[] ): Promise<void> {
        log.traceInOut( "SipxProvider.release()" );
    }
}
