import { DatabaseFactory, DatabasePlatform, DatabaseService, databaseServiceFactory } from "@dao/database";
import { RestFilterAction } from "../../../rest/restFilterAction";
import type { RestRequestContext } from "../../../rest/restRequestContext";

export abstract class AbstractRestDatabaseFilterAction extends RestFilterAction {

    protected constructor( name: string, context: RestRequestContext ) {
        super( name, context );
    }

    protected databaseService(): DatabaseService | undefined {
        if( this.context.sessionId == null ) {
            return undefined;
        }
        return databaseServiceFactory.get( this.context.sessionId );
    }

    protected databaseFactory(): DatabaseFactory | undefined {
        if( this.context.databasePlatform == null || this.context.databaseName == null ) {
            return undefined;
        }
        return this.databaseService()?.databaseFactory(
            this.context.databasePlatform as DatabasePlatform,
            this.context.databaseName
        );
    }

    protected pathElements(): string[] {
        return new URL( this.context.request.url ?? "/", "http://localhost" ).pathname
            .split( "/" )
            .filter( element => element.length > 0 );
    }
}
