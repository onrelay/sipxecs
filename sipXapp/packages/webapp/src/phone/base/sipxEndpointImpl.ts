import type { SipxEndpoint } from "../spec/sipxEndpoint";

export class SipxEndpointImpl implements SipxEndpoint {

    constructor( params: { uri: string; displayName?: string } ) {
        log.traceIn( "SipxEndpoint.constructor()" );
        try {
            this.uri = params.uri;
            this.displayName = params.displayName;
        } catch( error ) {
            log.warn( "Error constructing SIP endpoint", error );
            throw error;
        } finally {
            log.traceOut( "SipxEndpoint.constructor()" );
        }
    }

    readonly uri: string;

    readonly displayName?: string;
}
import { log } from "@dao/common";
