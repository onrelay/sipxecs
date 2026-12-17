import { Authentication, AuthenticationSessionId } from "@dao/authentication";
import type { RestRequestContext } from "../../../rest/restServer";
import { AbstractRestDatabaseFilterAction } from "./abstractRestDatabaseFilterAction";

export class RestDatabaseAuthenticationFilterAction extends AbstractRestDatabaseFilterAction {

    constructor(
        context: RestRequestContext,
        private readonly authentication: (
            sessionId: AuthenticationSessionId
        ) => Promise<Authentication | undefined>
    ) {
        super( "restDatabaseAuthenticationFilter", context );
    }

    protected async passes(): Promise<boolean> {
        if( this.context.sessionId == null ) {
            return false;
        }

        const authentication = await this.authentication(
            this.context.sessionId
        );
        if( authentication == null ) {
            return false;
        }

        const databaseService = this.databaseService();
        const authorizedEntity = databaseService?.authorizedEntity();
        if( databaseService == null || authorizedEntity == null ) {
            return false;
        }

        this.context.authentication = authentication;
        return true;
    }
}
