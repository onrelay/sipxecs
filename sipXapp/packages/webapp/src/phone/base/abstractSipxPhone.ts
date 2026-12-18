import { AbstractObservable, log } from "@dao/common";
import type { Monitor, Observation } from "@dao/common";
import type { SipxEndpoint } from "../spec/sipxEndpoint";
import type { SipxPhone } from "../spec/sipxPhone";

export abstract class AbstractSipxPhone extends AbstractObservable implements SipxPhone {

    readonly endpoints: ReadonlyMap<string, SipxEndpoint> = new Map<string, SipxEndpoint>();

    protected async monitor( _monitor: Monitor, _observationFilter?: Observation[], _objectIdsFilter?: string[] ): Promise<void> {
        log.traceInOut( "SipxPhone.monitor()" );
    }

    protected async release( _observationFilter?: Observation[], _objectIdsFilter?: string[] ): Promise<void> {
        log.traceInOut( "SipxPhone.release()" );
    }
}
