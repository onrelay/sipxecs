import { AuthenticationCredentials, AuthenticationMethods } from "@dao/authentication";
import { AbstractLogin } from "./abstractLogin";

export class MagicLinkLogin extends AbstractLogin {

    protected readonly authenticationMethod = AuthenticationMethods.MagicLink;

    constructor( maxRetries: number, sessionId: string ) {
        super( maxRetries, sessionId );
    }

    request = async ( email: string ): Promise<void> => {
        await this.beginConfigured( AuthenticationMethods.MagicLink, { email } );
    }

    override login = async ( credentials: AuthenticationCredentials ): Promise<void> => {
        if( credentials.email == null || credentials.email.length === 0 ) {
            throw new Error( "An email address is required" );
        }
        await this.request( credentials.email );
    }

    confirm = async ( token: string ): Promise<void> => {
        await this.confirmMagicLink( token );
    }
}
