import { DatabasePlatforms } from "@dao/database";
import type { RestRequestContext } from "../../../rest/restRequestContext";
import { AbstractRestDatabaseFilterAction } from "./abstractRestDatabaseFilterAction";

export class RestDatabasePlatformFilterAction extends AbstractRestDatabaseFilterAction {

    constructor( context: RestRequestContext ) {
        super( "restDatabasePlatformFilter", context );
    }

    protected async passes(): Promise<boolean> {
        const databasePlatform = this.pathElements()[0];
        if( databasePlatform == null ||
            !Object.values( DatabasePlatforms ).includes( databasePlatform as never ) ) {
            return false;
        }

        this.context.databasePlatform = databasePlatform;
        return true;
    }
}
