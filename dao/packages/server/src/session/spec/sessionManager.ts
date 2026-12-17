import { Authentication, AuthenticationSessionId } from "@dao/authentication";
import { AuthorizedEntity, DatabaseService } from "@dao/database";
import { SecurityService } from "@dao/security";

export interface SessionManager {
    addSession( clientSessionId: string, serverSessionId?: AuthenticationSessionId, expiresAt?: Date ): Promise<AuthenticationSessionId>;
    authenticate( serverSessionId: AuthenticationSessionId, authentication: Authentication, authorizedEntity: AuthorizedEntity ): Promise<void>;
    authentication( serverSessionId: AuthenticationSessionId ): Promise<Authentication | undefined>;
    serverSessionIdForClient( clientSessionId: string ): AuthenticationSessionId | undefined;
    databaseService( serverSessionId: AuthenticationSessionId ): DatabaseService | undefined;
    securityService( serverSessionId: AuthenticationSessionId ): SecurityService | undefined;
    removeSession( serverSessionId: AuthenticationSessionId ): Promise<boolean>;
    clear(): Promise<void>;
}
