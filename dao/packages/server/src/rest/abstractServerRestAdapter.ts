import { IncomingMessage, ServerResponse } from "node:http";
import { createServer, Server } from "node:https";
import { ConfigurationManager } from "@dao/configuration";

export class AbstractServerRestAdapter {

    constructor( private readonly configurationManager: ConfigurationManager ) {
    }

    register( path: string, transport: AbstractServerRestAdapter, stripPrefix = false ): void {
        const prefix = path === "/" ? "" : path.replace( /\/+$/, "" );

        if( prefix !== "" && !prefix.startsWith( "/" ) ) {
            throw new Error( "REST route must start with /" );
        }

        if( this.routes.some( route => route.prefix === prefix ) ) {
            throw new Error( "REST route is already registered: " + path );
        }

        this.routes.push( { prefix, transport, stripPrefix } );
        this.routes.sort( ( first, second ) => second.prefix.length - first.prefix.length );
    }

    async start(): Promise<void> {
        const key = this.configurationManager.config( "https", "key" );
        const cert = this.configurationManager.config( "https", "cert" );
        const port = Number( this.configurationManager.config( "https", "port" ) );

        if( key == null || cert == null || !Number.isInteger( port ) ) {
            throw new Error( "Incomplete HTTPS configuration" );
        }

        this.server = createServer( { key, cert }, ( request, response ) => {
            void this.handleRequest( request, response );
        } );

        await new Promise<void>( (resolve, reject) => {
            this.server!.once( "error", reject );
            this.server!.listen( port, resolve );
        } );
    }

    async stop(): Promise<void> {
        if( this.server == null ) {
            return;
        }

        await new Promise<void>( (resolve, reject) => {
            this.server!.close( error => error == null ? resolve() : reject( error ) );
        } );

        delete this.server;
    }

    async handleRequest( request: IncomingMessage, response: ServerResponse ): Promise<void> {
        const originalUrl = request.url;

        if( originalUrl == null ) {
            response.statusCode = 400;
            response.end();
            return;
        }

        const pathname = new URL( originalUrl, "http://localhost" ).pathname;
        const route = this.routes.find( candidate => candidate.prefix === "" ||
            pathname === candidate.prefix || pathname.startsWith( candidate.prefix + "/" ) );

        if( route == null ) {
            response.statusCode = 404;
            response.end();
            return;
        }

        try {
            if( route.stripPrefix && route.prefix !== "" ) {
                const remainingUrl = originalUrl.slice( route.prefix.length );
                request.url = remainingUrl.startsWith( "/" ) ? remainingUrl : "/" + remainingUrl;
            }

            await route.transport.handleRequest( request, response );
        } catch( _error ) {
            if( !response.headersSent ) {
                response.statusCode = 500;
            }
            response.end();
        } finally {
            request.url = originalUrl;
        }
    }

    private readonly routes: Array<{ prefix: string; transport: AbstractServerRestAdapter; stripPrefix: boolean }> = [];

    private server?: Server;
}