import { Target, Targets } from "@dao/common";
import { SipxServerConfigurationManager } from "@sipxdao";
import { SipxAppConfigurationManager } from "sipxapp-configuration";
import { SipxAppServerApplication } from "./application/sipxAppServerApplication";
import { isLocalHost, readRestCredentials } from "./credentials";
import { startEmulatorListener } from "./emulatorListener";

async function main(): Promise<void> {
    const target = process.env.TARGET ?? Targets.Production;
    if( !Object.values( Targets ).some( value => value === target ) ) {
        throw new Error( "Unknown target: " + target );
    }

    const configuration = new SipxServerConfigurationManager( target as Target );
    const host = configuration.config( "sipxRest", "host" );
    if( typeof host !== "string" || host.trim().length === 0 ) {
        throw new Error( "sipXecs REST host is not configured" );
    }

    // sipXecs has a self-signed certificate by default
    if( isLocalHost( host ) ) {
        process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
    }

    const adminUsername = target === Targets.Emulator ? configuration.config( "sipxRest", "adminUsername" ) : undefined;
    const credentials = await readRestCredentials( host, adminUsername );
    const application = new SipxAppServerApplication( target as Target, credentials );
    await application.start();

    if( target === Targets.Emulator ) {
        const appConfiguration = new SipxAppConfigurationManager( target as Target );
        const protocol = appConfiguration.config( "application", "listener.protocol" );
        const listenerHost = appConfiguration.config( "application", "listener.host" );
        const port = appConfiguration.config( "application", "listener.port" );

        if( protocol !== "http" || listenerHost !== "127.0.0.1" || !Number.isInteger( port ) || port < 1 || port > 65535 ) {
            throw new Error( "Invalid sipXapp emulator listener configuration" );
        }

        await startEmulatorListener( application, listenerHost, port );
        console.log( "sipXapp emulator listening at " + protocol + "://" + listenerHost + ":" + port + "/sipxapp" );
    }
    else {
        console.log( "sipXapp DAO initialized; the REST bridge is not started." );
    }
}

main().catch( error => {
    console.error( "sipXapp initialization failed:", error instanceof Error ? error.message : "Unknown error" );
    process.exitCode = 1;
} );