import { IncomingMessage, ServerResponse } from "node:http";
import { createServer, Server } from "node:https";
import { AuthenticatedEntity, AuthenticationSessionId } from "@dao/authentication";
import { AbstractAction } from "@dao/common";
import { ConfigurationManager } from "@dao/configuration";
import { RestFilterAction } from "./restFilterAction";

export type RestRequestContext = {
    request: IncomingMessage;
    response: ServerResponse;
    sessionId?: AuthenticationSessionId;
    authenticatedEntity?: AuthenticatedEntity;
    databasePlatform?: string;
    databaseName?: string;
};

export type RestFilterActionFactory = ( requestContext: RestRequestContext ) => RestFilterAction;

export type RestRouteAction = AbstractAction;

export type RestRouteActionFactory = ( requestContext: RestRequestContext ) => RestRouteAction;

export class RestServer {

    constructor(
        private readonly configurationManager: ConfigurationManager,
        private readonly routeActionFactory: RestRouteActionFactory
    ) {}

    registerFilterAction( filterActionFactory: RestFilterActionFactory ): void {
        this.filterActionFactories.push( filterActionFactory );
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

        const requestContext: RestRequestContext = { request, response };
        try {
            for( const filterActionFactory of this.filterActionFactories ) {
                const filterAction = filterActionFactory( requestContext );
                if( !await filterAction.execute() ) {
                    if( !response.writableEnded ) {
                        response.statusCode = 403;
                        response.end();
                    }
                    return;
                }
            }

            await this.routeActionFactory( requestContext ).execute();
        } catch( _error ) {
            if( !response.headersSent ) {
                response.statusCode = 500;
            }
            if( !response.writableEnded ) {
                response.end();
            }
        } finally {
            request.url = originalUrl;
        }
    }

    private readonly filterActionFactories: RestFilterActionFactory[] = [];

    private server?: Server;
}
