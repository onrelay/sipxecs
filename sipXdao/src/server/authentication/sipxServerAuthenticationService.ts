import { Context, log } from "@dao/common";
import {
    AuthenticationCredentials,
    AuthenticationMethod,
    Authentication
} from "@dao/authentication";
import { AbstractSipxAuthenticationService } from "../../authentication/abstractSipxAuthenticationService";
import { SipxAuthenticate } from "../action/sipxAuthenticate";
import { SessionManager } from "@dao/server";

export class SipxServerAuthenticationService extends AbstractSipxAuthenticationService {

    constructor( context: Context, private readonly sessionManager: SessionManager ) {
        super( context );
    }

    async login(
        authenticationMethod: AuthenticationMethod,
        authenticationCredentials: AuthenticationCredentials,
        onLoginNotify: (
            authentication?: Authentication,
            sessionId?: string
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
            await onLoginNotify( result.authentication, result.sessionId );
        } catch( error ) {
            log.warn( "Error authenticating server session", clientSessionId, error );
            throw error;
        }
    }

    async logout(): Promise<void> {
    }
}
