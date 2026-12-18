import { AuthenticationCredentials, AuthenticationMethods } from "@dao/authentication";
import { AbstractLogin } from "./abstractLogin";

export class BasicLogin extends AbstractLogin {

    protected readonly authenticationMethod = AuthenticationMethods.Basic;

    constructor( maxRetries: number, sessionId: string ) {
        super( maxRetries, sessionId );
    }

    override login = async ( credentials: AuthenticationCredentials ): Promise<void> => {
        await this.beginConfigured( AuthenticationMethods.Basic, credentials );
    }
}
