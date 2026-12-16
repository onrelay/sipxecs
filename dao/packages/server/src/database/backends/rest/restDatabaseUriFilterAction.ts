import type { RestRequestContext } from "../../../rest/restServer";
import { AbstractRestDatabaseFilterAction } from "./abstractRestDatabaseFilterAction";

export class RestDatabaseUriFilterAction extends AbstractRestDatabaseFilterAction {

    constructor( context: RestRequestContext ) {
        super( "restDatabaseUriFilter", context );
    }

    protected async passes(): Promise<boolean> {
        if( this.context.sessionId == null ||
            this.context.databasePlatform == null ||
            this.context.databaseName == null ||
            this.context.request.url == null ) {
            return false;
        }

        const databaseFactory = this.databaseFactory();
        if( databaseFactory == null ) {
            return false;
        }

        return databaseFactory.databaseFromUri( this.context.request.url ) != null;
    }
}
