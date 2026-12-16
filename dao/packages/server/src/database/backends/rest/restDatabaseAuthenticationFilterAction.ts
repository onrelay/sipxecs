import { AuthenticatedEntity, AuthenticationSessionId } from "@dao/authentication";
import type { RestRequestContext } from "../../../rest/restServer";
import { AbstractRestDatabaseFilterAction } from "./abstractRestDatabaseFilterAction";

export class RestDatabaseAuthenticationFilterAction extends AbstractRestDatabaseFilterAction {

    constructor(
        context: RestRequestContext,
        private readonly authenticatedEntity: (
            sessionId: AuthenticationSessionId
        ) => Promise<AuthenticatedEntity | undefined>
    ) {
        super( "restDatabaseAuthenticationFilter", context );
    }

    protected async passes(): Promise<boolean> {
        if( this.context.sessionId == null ) {
            return false;
        }

        const authenticatedEntity = await this.authenticatedEntity(
            this.context.sessionId
        );
        if( authenticatedEntity == null ) {
            return false;
        }

        const databaseService = this.databaseService();
        const currentEntity = databaseService?.currentEntity();
        if( databaseService == null || currentEntity == null ) {
            return false;
        }

        await databaseService.setCurrentEntity( currentEntity );
        this.context.authenticatedEntity = authenticatedEntity;
        return true;
    }
}
