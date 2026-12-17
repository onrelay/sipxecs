import type { RestRequestContext } from "../../../rest/restRequestContext";
import { AbstractRestDatabaseFilterAction } from "./abstractRestDatabaseFilterAction";

export class RestDatabaseNameFilterAction extends AbstractRestDatabaseFilterAction {

    constructor( context: RestRequestContext ) {
        super( "restDatabaseNameFilter", context );
    }

    protected async passes(): Promise<boolean> {
        if( this.context.sessionId == null || this.context.databasePlatform == null ) {
            return false;
        }

        const databaseName = this.pathElements()[1];
        if( databaseName == null || databaseName.length === 0 ) {
            return false;
        }

        this.context.databaseName = databaseName;
        const databaseFactory = this.databaseFactory();
        if( databaseFactory == null ) {
            delete this.context.databaseName;
            return false;
        }

        return true;
    }
}
