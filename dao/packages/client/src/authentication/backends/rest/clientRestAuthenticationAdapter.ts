import { AuthenticationCredentials, AuthenticationMethod } from "@dao/authentication";
import { AbstractClientRestAdapter } from "../../../rest/abstractClientRestAdapter";

export class ClientRestAuthenticationAdapter extends AbstractClientRestAdapter {

    async login( authenticationMethod: AuthenticationMethod, authenticationCredentials: AuthenticationCredentials ): Promise<Response> {

        return fetch( this.url( "authentication/login" ), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify( { authenticationMethod, authenticationCredentials } ),
            cache: "no-store"
        } );
    }

    async logout(): Promise<Response> {
        return fetch( this.url( "authentication/logout" ), { method: "POST", cache: "no-store" } );
    }

    async refresh(): Promise<Response> {
        return fetch( this.url( "authentication/refresh" ), { method: "POST", cache: "no-store" } );
    }

    async session(): Promise<Response> {
        return fetch( this.url( "authentication/session" ), { cache: "no-store" } );
    }
}