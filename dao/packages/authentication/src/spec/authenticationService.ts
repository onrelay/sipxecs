import { Service } from "@dao/common"
import { AuthenticatedEntity } from "../types/authenticatedEntity";
import { AuthenticationMethod } from "../defs/authenticationMethod";
import { AuthenticationCredentials } from "../types/authenticationCredentials";
import { AuthenticationSessionId } from "../types/entitySession";

export const AuthenticationServiceName = "authentication";
export const AuthenticationConfigurationName = "authentication";
export const AuthenticationMethodConfigurationKey = "authenticationMethod";
export const AuthenticationMaxRetriesConfigurationKey = "maxRetries";

export interface AuthenticationService extends Service {

    start() : Promise<void>;

    authenticationMethod() : Promise<AuthenticationMethod>;

    maxRetries() : Promise<number>;

    login( authenticationMethod : AuthenticationMethod,
        authenticationCredentials : AuthenticationCredentials,
    onNotify : ( authenticatedEntity? : AuthenticatedEntity, sessionId? : AuthenticationSessionId ) => Promise<void>,
    clientSessionId: string
     ) : Promise<void>;

    logout() : Promise<void>;

    authenticatedEntity() : AuthenticatedEntity | undefined;
}
