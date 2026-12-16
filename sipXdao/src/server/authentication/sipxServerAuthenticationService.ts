import { Context, log } from "@dao/common";
import {
    AuthenticationCredentials,
    AuthenticationMethod,
    AuthenticatedEntity,
    AuthenticationSessionId
} from "@dao/authentication";
import { AbstractSipxAuthenticationService } from "../../authentication/abstractSipxAuthenticationService";
import { SipxAuthenticate } from "../action/sipxAuthenticate";
import { SipxSessionManager } from "../application/sipxSessionManager";

export class SipxServerAuthenticationService extends AbstractSipxAuthenticationService {

    constructor( context: Context, private readonly sessionManager: SipxSessionManager ) {
        super( context );
    }

    async login(
        authenticationMethod: AuthenticationMethod,
        authenticationCredentials: AuthenticationCredentials,
        onLoginNotify: (
            authenticatedEntity?: AuthenticatedEntity,
            sessionId?: AuthenticationSessionId
        ) => Promise<void>,
        clientSessionId: string
    ): Promise<void> {
        const action = new SipxAuthenticate( {
            clientSessionId,
            authenticationMethod,
            credentials: authenticationCredentials,
            sessionManager: this.sessionManager
        } );

        try {
            const result = await action.execute();
            await onLoginNotify( result.authenticatedEntity, result.sessionId );
        } catch( error ) {
            log.warn( "Error authenticating server session", clientSessionId, error );
            throw error;
        }
    }

    async logout(): Promise<void> {
    }
}
