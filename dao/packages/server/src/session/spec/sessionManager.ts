import { Authentication } from "@dao/authentication";
import { AuthorizedEntity, DatabaseService } from "@dao/database";
import { SecurityService } from "@dao/security";

export interface SessionManager {
    addSession( clientSessionId: string, serverSessionId?: string, expiresAt?: Date ): Promise<string>;
    authenticate( serverSessionId: string, authentication: Authentication, authorizedEntity: AuthorizedEntity ): Promise<void>;
    authentication( serverSessionId: string ): Promise<Authentication | undefined>;
    serverSessionIdForClient( clientSessionId: string ): string | undefined;
    databaseService( serverSessionId: string ): DatabaseService | undefined;
    securityService( serverSessionId: string ): SecurityService | undefined;
    removeSession( serverSessionId: string ): Promise<boolean>;
    clear(): Promise<void>;
}
