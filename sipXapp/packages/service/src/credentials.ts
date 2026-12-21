import { isIP } from "node:net";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";

export function isLocalHost( host: string ): boolean {
    const normalized = host.trim().toLowerCase().replace( /^\[|\]$/g, "" ).replace( /\.$/, "" );

    return normalized === "localhost" || normalized === "::1" ||
        ( isIP( normalized ) === 4 && normalized.startsWith( "127." ) );
}

export async function readRestCredentials( host: string, configuredAdminUsername?: string ): Promise<{ username: string; password: string } | undefined> {
    if( isLocalHost( host ) ) {
        return undefined;
    }

    if( !process.stdin.isTTY || !process.stdout.isTTY ) {
        throw new Error( "Remote sipXecs access requires an interactive terminal" );
    }

    let muted = false;
    const output = new Writable( {
        write( chunk, _encoding, callback ) {
            if( !muted ) {
                process.stdout.write( chunk );
            }
            callback();
        }
    } );
    const input = createInterface( { input: process.stdin, output, terminal: true } );

    try {
        const adminUsername = configuredAdminUsername ?? await input.question( "sipXecs admin username for " + host + ": " );
        if( adminUsername.length === 0 || adminUsername.includes( ":" ) ) {
            throw new Error( "A valid sipXecs admin username is required" );
        }

        process.stdout.write( "sipXecs admin password for " + adminUsername + " at " + host + ": " );
        muted = true;
        const adminPassword = await input.question( "" );
        muted = false;
        process.stdout.write( "\n" );

        if( adminPassword.length === 0 ) {
            throw new Error( "A sipXecs admin password is required" );
        }

        return { username: adminUsername, password: adminPassword };
    } finally {
        input.close();
    }
}