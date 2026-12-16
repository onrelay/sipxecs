import { IncomingMessage, ServerResponse } from "node:http";
import { TLSSocket } from "node:tls";
import { AuthenticationCredentials, AuthenticationMethod, AuthenticationMethods, AuthenticationService, AuthenticatedEntity, AuthenticationSessionId } from "@dao/authentication";
import { HttpOperation, HttpOperations } from "@dao/database";
import { AbstractServerRestAdapter } from "../../../rest/abstractServerRestAdapter";
import type { RestRequestContext } from "../../../rest/restServer";

const UrlBase = "http://localhost";
const AuthenticationPath = "/authentication";
const LoginPath = AuthenticationPath + "/login";
const AuthenticationRoutePrefix = AuthenticationPath + "/";
const CacheControlHeader = "Cache-Control";
const CacheControlValue = "no-store";
const AllowHeader = "Allow";
const ContentTypeHeader = "Content-Type";
const SetCookieHeader = "Set-Cookie";
const SessionCookieName = "sipxapp_session";
const SessionCookieSeparator = ";";
const CookieAssignmentSeparator = "=";
const CookiePathAttribute = "Path=";
const HttpOnlyCookieAttribute = "HttpOnly";
const SameSiteCookieAttribute = "SameSite=Lax";
const SecureCookieAttribute = "Secure";
const JsonContentType = "application/json";
const ErrorProperty = "error";
const InvalidRequestError = "Invalid authentication request";
const AuthenticationFailedError = "Authentication failed";
const Methods: Readonly<Record<string, HttpOperation>> = {
    [LoginPath]: HttpOperations.Post
};

export class ServerRestAuthenticationAdapter extends AbstractServerRestAdapter {

    constructor(
        baseUrl: string,
        private readonly authenticationService: AuthenticationService
    ) {
        super();

        this.basePath = new URL( baseUrl, UrlBase ).pathname.replace( /\/+$/, "" );
    }

    async handleRequest( requestContext: RestRequestContext ): Promise<void> {
        const { request, response } = requestContext;
        const route = new URL( request.url ?? "/", UrlBase ).pathname;

        if( !route.startsWith( AuthenticationRoutePrefix ) ) {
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

        await this.login( request, response );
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
        const clientSessionId = command.clientSessionId;
        if( typeof authenticationMethod !== "string" ||
            !Object.values( AuthenticationMethods ).includes( authenticationMethod as AuthenticationMethod ) ||
            credentials == null || typeof credentials !== "object" || Array.isArray( credentials ) ||
            typeof clientSessionId !== "string" || clientSessionId.length === 0 ) {
            this.respondError( response, 400, InvalidRequestError );
            return;
        }

        let notified = false;
        const onNotify = async (
            authenticatedEntity?: AuthenticatedEntity,
            sessionId?: AuthenticationSessionId
        ): Promise<void> => {
            if( notified || response.writableEnded ) {
                return;
            }
            notified = true;

            if( authenticatedEntity == null || sessionId == null ) {
                this.respondError( response, 401, AuthenticationFailedError );
                return;
            }

            response.setHeader( SetCookieHeader, this.sessionCookie( clientSessionId, request ) );
            response.statusCode = 200;
            response.setHeader( ContentTypeHeader, JsonContentType );
            response.end( JSON.stringify( this.serializableEntity( authenticatedEntity ) ) );
        };

        try {
            await this.authenticationService.login(
                authenticationMethod as AuthenticationMethod,
                credentials as AuthenticationCredentials,
                onNotify,
                clientSessionId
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

    private serializableEntity( authenticatedEntity: AuthenticatedEntity ): object {
        return {
            ...authenticatedEntity,
            claims: Object.fromEntries( authenticatedEntity.claims )
        };
    }

    private sessionCookie( clientSessionId: string, request: IncomingMessage ): string {
        const cookiePath = this.basePath || "/";
        const forwardedProtocol = request.headers["x-forwarded-proto"];
        const isSecure = request.socket instanceof TLSSocket || forwardedProtocol === "https";
        const attributes = [
            CookiePathAttribute + cookiePath,
            HttpOnlyCookieAttribute,
            SameSiteCookieAttribute
        ];

        if( isSecure ) {
            attributes.push( SecureCookieAttribute );
        }
        return SessionCookieName + "=" + clientSessionId + "; " + attributes.join( SessionCookieSeparator + " " );
    }

    private respondError( response: ServerResponse, status: number, message: string ): void {
        response.statusCode = status;
        response.setHeader( ContentTypeHeader, JsonContentType );
        response.end( JSON.stringify( { [ErrorProperty]: message } ) );
    }
}