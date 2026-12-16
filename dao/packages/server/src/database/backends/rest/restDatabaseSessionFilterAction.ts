import { AuthenticationSessionId } from "@dao/authentication";
import { RestFilterAction } from "../../../rest/restFilterAction";
import type { RestRequestContext } from "../../../rest/restServer";

const SessionCookieName = "sipxapp_session";

export class RestDatabaseSessionFilterAction extends RestFilterAction {

    constructor(
        context: RestRequestContext,
        private readonly serverSessionIdForClient: (
            clientSessionId: string
        ) => AuthenticationSessionId | undefined
    ) {
        super( "restDatabaseSessionFilter", context );
    }

    protected async passes(): Promise<boolean> {
        const clientSessionId = this.clientSessionId();
        if( clientSessionId == null ) {
            return false;
        }

        const sessionId = this.serverSessionIdForClient( clientSessionId );
        if( sessionId == null ) {
            return false;
        }

        this.context.sessionId = sessionId;
        return true;
    }

    private clientSessionId(): string | undefined {
        for( const cookie of ( this.context.request.headers.cookie ?? "" ).split( ";" ) ) {
            const [name, ...valueParts] = cookie.trim().split( "=" );
            if( name === SessionCookieName ) {
                return valueParts.join( "=" ) || undefined;
            }
        }
        return undefined;
    }
}
