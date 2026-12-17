import type { RestRequestContext } from "../../../rest/restRequestContext";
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

        const path = databaseFactory.uriToPath( this.context.request.url );
        if( path == null || !path.startsWith( "/" ) || /[%\\:#]/.test( path ) ||
            !path.split( "/" ).slice( 1 ).every( element => element.length > 0 && element !== "." && element !== ".." ) ) {
            return false;
        }
        return databaseFactory.databaseFromUri( this.context.request.url ) != null;
    }
}
