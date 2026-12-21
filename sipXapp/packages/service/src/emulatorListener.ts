import { createServer, Server } from "node:http";
import { SipxAppServerApplication } from "./application/sipxAppServerApplication";

export async function startEmulatorListener( application: SipxAppServerApplication, host: string, port: number ): Promise<Server> {

    const server = createServer( ( request, response ) => {
        application.handleRequest( request, response ).catch( () => {
            if( !response.headersSent ) {
                response.statusCode = 500;
            }
            response.end();
        } );
    } );

    await new Promise<void>( ( resolve, reject ) => {
        server.once( "error", reject );
        server.listen( port, host, () => {
            server.removeListener( "error", reject );
            resolve();
        } );
    } );

    return server;
}