import { AuthenticationSessionId, authenticationServiceFactory } from "@dao/authentication";
import { TLSSocket } from "node:tls";
import { AbstractAction, AbstractState, log } from "@dao/common";
import { ServerRestAuthenticationAdapter } from "@dao/server";
import { AbstractServerRestDatabaseAdapter } from "@dao/server";
import { SipxSessionManager } from "../application/sipxSessionManager";
import { RestRequestContext } from "@dao/server";

const RestServerUrlBase = "http://localhost";
const AuthenticationPath = "/authentication";
const DatabasePath = "/rest";
const SessionCookieName = "sipxapp_session";

export class RouteRequestAction extends AbstractAction {

    private static RequestState = class extends AbstractState {
        constructor( params: { name: string; routeAction: RouteRequestAction } ) {
            super( { name: params.name, stateMachine: params.routeAction } );
            this.routeAction = params.routeAction;
        }

        readonly routeAction: RouteRequestAction;
    }

    private static StartState = class extends RouteRequestAction.RequestState {
        protected override async onEnter(): Promise<void> {
            const { routeAction } = this;
            const { context } = routeAction;
            log.traceIn( "RouteRequestAction.StartState.onEnter()", context.request.method, context.request.url );
            const originalUrl = context.request.url ?? "/";

            try {
                const parsedUrl = new URL( originalUrl, RestServerUrlBase );
                const pathname = parsedUrl.pathname;
                if( routeAction.basePath !== "" &&
                    !pathname.startsWith( routeAction.basePath + "/" ) &&
                    pathname !== routeAction.basePath ) {
                    routeAction.respondNotFound( context );
                    await routeAction.finish();
                    return;
                }

                const relativePath = routeAction.basePath === ""
                    ? pathname
                    : pathname.slice( routeAction.basePath.length ) || "/";
                if( relativePath === AuthenticationPath || relativePath.startsWith( AuthenticationPath + "/" ) ) {
                    await routeAction.routeAuthentication( context, relativePath + parsedUrl.search );
                } else if( relativePath === DatabasePath || relativePath.startsWith( DatabasePath + "/" ) ) {
                    await routeAction.routeDatabase( context, relativePath + parsedUrl.search );
                } else {
                    routeAction.respondNotFound( context );
                }

                await routeAction.finish();
            } catch( error ) {
                await routeAction.finish( error as Error );
                throw error;
            } finally {
                context.request.url = originalUrl;
                log.traceOut( "RouteRequestAction.StartState.onEnter()" );
            }
        }
    }

    constructor(
        context: RestRequestContext,
        baseUrl: string,
        private readonly sessionManager: SipxSessionManager
    ) {
        super( { name: "routeRequest" } );
        this.context = context;
        this.basePath = new URL( baseUrl, RestServerUrlBase ).pathname.replace( /\/+$/, "" );
        this.startState = new RouteRequestAction.StartState( { name: "Start", routeAction: this } );
    }

    private async routeAuthentication( context: RestRequestContext, relativeUrl: string ): Promise<void> {
        log.traceIn( "RouteRequestAction.routeAuthentication()", relativeUrl );
        try {
            const path = new URL( relativeUrl, RestServerUrlBase ).pathname;
            if( path === AuthenticationPath + "/session" || path === AuthenticationPath + "/logout" ) {
                await this.routeSession( context, path );
                return;
            }

            const authenticationService = authenticationServiceFactory.get();
            if( authenticationService == null ) {
                context.response.statusCode = 503;
                context.response.end();
                return;
            }

            const adapter = new ServerRestAuthenticationAdapter(
                this.basePath,
                authenticationService
            );
            context.request.url = relativeUrl;
            await adapter.handleRequest( context );
        } catch( error ) {
            log.warn( "Error routing authentication request", error );
            throw error;
        } finally {
            log.traceOut( "RouteRequestAction.routeAuthentication()" );
        }
    }

    private async routeDatabase( context: RestRequestContext, relativeUrl: string ): Promise<void> {
        log.traceIn( "RouteRequestAction.routeDatabase()", relativeUrl );
        try {
            const adapter = new AbstractServerRestDatabaseAdapter(
                clientSessionId => this.sessionManager.serverSessionIdForClient( clientSessionId ),
                sessionId => this.sessionManager.authenticatedEntity( sessionId )
            );
            context.request.url = relativeUrl;
            await adapter.handleRequest( context );
        } catch( error ) {
            log.warn( "Error routing database request", error );
            throw error;
        } finally {
            log.traceOut( "RouteRequestAction.routeDatabase()" );
        }
    }

    private async routeSession( context: RestRequestContext, path: string ): Promise<void> {
        const isLogout = path === AuthenticationPath + "/logout";
        const method = isLogout ? "POST" : "GET";
        context.response.setHeader( "Cache-Control", "no-store" );
        if( context.request.method !== method ) {
            context.response.statusCode = 405;
            context.response.setHeader( "Allow", method );
            context.response.end();
            return;
        }

        const clientSessionId = this.clientSessionId( context.request.headers.cookie );
        const sessionId = clientSessionId == null
            ? undefined
            : this.sessionManager.serverSessionIdForClient( clientSessionId );
        if( isLogout ) {
            if( sessionId != null ) {
                await this.sessionManager.removeSession( sessionId );
            }
            const secure = context.request.socket instanceof TLSSocket || context.request.headers["x-forwarded-proto"] === "https";
            const cookie = SessionCookieName + "=; Path=" + ( this.basePath || "/" ) + "; HttpOnly; SameSite=Lax; Max-Age=0";
            context.response.setHeader( "Set-Cookie", secure ? cookie + "; Secure" : cookie );
            context.response.statusCode = 204;
            context.response.end();
            return;
        }

        const entity = sessionId == null ? undefined : await this.sessionManager.authenticatedEntity( sessionId );
        if( entity == null ) {
            context.response.statusCode = 401;
            context.response.setHeader( "Content-Type", "application/json" );
            context.response.end( JSON.stringify( { error: "A valid authentication session is required" } ) );
            return;
        }

        context.response.statusCode = 200;
        context.response.setHeader( "Content-Type", "application/json" );
        context.response.end( JSON.stringify( { ...entity, claims: Object.fromEntries( entity.claims ) } ) );
    }

    private clientSessionId( cookieHeader?: string ): string | undefined {
        for( const cookie of ( cookieHeader ?? "" ).split( ";" ) ) {
            const [name, ...valueParts] = cookie.trim().split( "=" );
            if( name === SessionCookieName ) {
                return valueParts.join( "=" ) || undefined;
            }
        }
        return undefined;
    }

    private respondNotFound( context: RestRequestContext ): void {
        context.response.statusCode = 404;
        context.response.end();
    }

    result(): void {}

    private readonly basePath: string;
    readonly context: RestRequestContext;

    protected readonly startState: AbstractState;
}
