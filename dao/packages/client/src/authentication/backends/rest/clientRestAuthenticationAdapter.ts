import { AuthenticationCredentials, AuthenticationMethod } from "@dao/authentication";
import { AbstractClientRestAdapter } from "../../../rest/abstractClientRestAdapter";

export class ClientRestAuthenticationAdapter extends AbstractClientRestAdapter {

    async login( authenticationMethod: AuthenticationMethod, authenticationCredentials: AuthenticationCredentials, clientSessionId: string ): Promise<Response> {

        return fetch( this.url( "authentication/login" ), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify( { authenticationMethod, authenticationCredentials, clientSessionId } ),
            credentials: "include",
            cache: "no-store"
        } );
    }

    async logout(): Promise<Response> {
        return fetch( this.url( "authentication/logout" ), { method: "POST", credentials: "include", cache: "no-store" } );
    }

    async refresh(): Promise<Response> {
        return fetch( this.url( "authentication/refresh" ), { method: "POST", credentials: "include", cache: "no-store" } );
    }

    async session(): Promise<Response> {
        return fetch( this.url( "authentication/session" ), { credentials: "include", cache: "no-store" } );
    }
}