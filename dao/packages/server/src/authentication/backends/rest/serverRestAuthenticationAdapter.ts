import { IncomingMessage, ServerResponse } from "node:http";
import { ConfigurationManager } from "@dao/configuration";
import { AuthenticationCredentials, AuthenticationMethod, AuthenticationMethods, AuthenticationService, AuthenticatedEntity } from "@dao/authentication";
import { HttpOperation, HttpOperations } from "@dao/database";
import { AbstractServerRestAdapter } from "../../../rest/abstractServerRestAdapter";

const UrlBase = "http://localhost";
const AuthenticationPath = "/authentication";
const LoginPath = AuthenticationPath + "/login";
const LogoutPath = AuthenticationPath + "/logout";
const AuthenticationRoutePrefix = AuthenticationPath + "/";
const CacheControlHeader = "Cache-Control";
const CacheControlValue = "no-store";
const AllowHeader = "Allow";
const ContentTypeHeader = "Content-Type";
const JsonContentType = "application/json";
const ErrorProperty = "error";
const InvalidRequestError = "Invalid authentication request";
const AuthenticationFailedError = "Authentication failed";
const Methods: Readonly<Record<string, HttpOperation>> = {
    [LoginPath]: HttpOperations.Post,
    [LogoutPath]: HttpOperations.Post
};

export class ServerRestAuthenticationAdapter extends AbstractServerRestAdapter {

    constructor(
        configurationManager: ConfigurationManager,
        baseUrl: string,
        router: AbstractServerRestAdapter,
        private readonly authenticationService: AuthenticationService
    ) {
        super( configurationManager );

        this.basePath = new URL( baseUrl, UrlBase ).pathname.replace( /\/+$/, "" );
        router.register( this.basePath + AuthenticationPath, this );
    }

    async handleRequest( request: IncomingMessage, response: ServerResponse ): Promise<void> {
        const path = new URL( request.url ?? "/", UrlBase ).pathname;
        const route = path.slice( this.basePath.length );

        if( path !== this.basePath + route || !route.startsWith( AuthenticationRoutePrefix ) ) {
            response.statusCode = 404;
            response.end();
            return;
        }

        const method = Methods[route];
        if( method == null ) {
            response.statusCode = 404;
            response.end();
            return;
        }

        response.setHeader( CacheControlHeader, CacheControlValue );
        if( request.method !== method ) {
            response.statusCode = 405;
            response.setHeader( AllowHeader, method );
            response.end();
            return;
        }

        if( route === LoginPath ) {
            await this.login( request, response );
            return;
        }

        try {
            await this.authenticationService.logout();
            response.statusCode = 204;
            response.end();
        } catch {
            this.respondError( response, 503, AuthenticationFailedError );
        }
    }

    private readonly basePath: string;

    private async login( request: IncomingMessage, response: ServerResponse ): Promise<void> {
        let body: unknown;

        try {
            body = await this.readBody( request );
        } catch {
            this.respondError( response, 400, InvalidRequestError );
            return;
        }

        if( body == null || typeof body !== "object" ) {
            this.respondError( response, 400, InvalidRequestError );
            return;
        }

        const command = body as Record<string, unknown>;
        const authenticationMethod = command.authenticationMethod;
        const credentials = command.authenticationCredentials;
        if( typeof authenticationMethod !== "string" ||
            !Object.values( AuthenticationMethods ).includes( authenticationMethod as AuthenticationMethod ) ||
            credentials == null || typeof credentials !== "object" || Array.isArray( credentials ) ) {
            this.respondError( response, 400, InvalidRequestError );
            return;
        }

        let notified = false;
        const onNotify = async ( authenticatedEntity?: AuthenticatedEntity ): Promise<void> => {
            if( notified || response.writableEnded ) {
                return;
            }
            notified = true;

            if( authenticatedEntity == null ) {
                this.respondError( response, 401, AuthenticationFailedError );
                return;
            }

            response.statusCode = 200;
            response.setHeader( ContentTypeHeader, JsonContentType );
            response.end( JSON.stringify( {
                ...authenticatedEntity,
                claims: Object.fromEntries( authenticatedEntity.claims )
            } ) );
        };

        try {
            await this.authenticationService.login(
                authenticationMethod as AuthenticationMethod,
                credentials as AuthenticationCredentials,
                onNotify
            );
        } catch {
            if( !notified && !response.writableEnded ) {
                this.respondError( response, 503, AuthenticationFailedError );
            }
        }
    }

    private readBody( request: IncomingMessage ): Promise<unknown> {
        return new Promise( ( resolve, reject ) => {
            let body = "";
            request.setEncoding( "utf8" );
            request.on( "data", chunk => body += chunk );
            request.on( "end", () => {
                try {
                    resolve( JSON.parse( body ) );
                } catch {
                    reject( new Error( InvalidRequestError ) );
                }
            } );
            request.on( "error", reject );
        } );
    }

    private respondError( response: ServerResponse, status: number, message: string ): void {
        response.statusCode = status;
        response.setHeader( ContentTypeHeader, JsonContentType );
        response.end( JSON.stringify( { [ErrorProperty]: message } ) );
    }
}