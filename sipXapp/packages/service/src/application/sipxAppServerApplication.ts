import { Target } from "@dao/common";
import { SipxServerApplication } from "@sipxdao";
import { SipxAppConfigurationManager } from "sipxapp-configuration";

export class SipxAppServerApplication extends SipxServerApplication {

    constructor( target: Target, credentials?: { username: string; password: string } ) {
        super( {
            target,
            configuration: new SipxAppConfigurationManager( target ),
            baseUrl: "/sipxapp",
            credentials
        } );
    }
}