import { AuthenticationSessionId } from "@dao/authentication";
import { AbstractAction } from "@dao/common";
import {
    DatabaseManager,
    DatabasePlatform,
    DatabaseService,
    databaseServiceFactory
} from "@dao/database";

export type DocumentRecordActionParameters = {
    sessionId: AuthenticationSessionId;
    databasePlatform: DatabasePlatform;
    databaseName: string;
    uri: string;
};

export abstract class AbstractDocumentRecordAction<Result> extends AbstractAction<Result> {

    protected constructor( name: string, params: DocumentRecordActionParameters ) {
        super( { name, sessionId: params.sessionId } );

        this.databasePlatform = params.databasePlatform;
        this.databaseName = params.databaseName;
        this.uri = params.uri;
    }

    protected async initializeDatabaseServices(): Promise<void> {
        const databaseService = databaseServiceFactory.get( this.sessionId );
        if( databaseService == null ) {
            throw new Error( "Authentication session is not active" );
        }
        const databaseManager = databaseService.databaseFactory(
            this.databasePlatform,
            this.databaseName
        )?.databaseManager;
        if( databaseManager == null ) {
            throw new Error( "Database manager is not configured for session" );
        }

        this._databaseService = databaseService;
        this._databaseManager = databaseManager;
    }

    protected get databaseService(): DatabaseService {
        if( this._databaseService == null ) {
            throw new Error( "Database service has not been initialized" );
        }
        return this._databaseService;
    }

    protected get databaseManager(): DatabaseManager {
        if( this._databaseManager == null ) {
            throw new Error( "Database manager has not been initialized" );
        }
        return this._databaseManager;
    }

    readonly databasePlatform: DatabasePlatform;
    readonly databaseName: string;
    readonly uri: string;

    private _databaseService?: DatabaseService;
    private _databaseManager?: DatabaseManager;
}
