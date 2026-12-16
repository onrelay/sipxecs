import { AbstractState } from "@dao/common";
import { DatabaseRecord, log } from "@dao/database";
import {
    AbstractDocumentRecordAction,
    DocumentRecordActionParameters
} from "./abstractDocumentRecordAction";

export class ReadDocumentRecordAction extends AbstractDocumentRecordAction<DatabaseRecord | undefined> {

    private static StartState = class extends AbstractState {
        constructor( action: ReadDocumentRecordAction ) {
            super( { name: "Start", stateMachine: action } );
            this.action = action;
        }

        protected override async onEnter(): Promise<void> {
            await super.onEnter();
            const { action } = this;
            log.traceIn( "ReadDocumentRecordAction.StartState.onEnter()", action.sessionId, action.uri );

            try {
                await action.initializeDatabaseServices();
                const databaseManager = action.databaseManager;
                const documentId = databaseManager.databaseFactory().documentId( action.uri );
                if( documentId === "new" ) {
                    const collectionDatabase = databaseManager.databaseFactory().collectionFromUri( action.uri );
                    if( collectionDatabase != null ) {
                        const newId = await databaseManager.newDocumentRecordId( collectionDatabase );
                        const newUri = action.uri.replace( /\/new(\?|$)/, "/" + newId + "$1" );
                        const newPath = databaseManager.databaseFactory().uriToPath( newUri );
                        if( newPath == null ) {
                            throw new Error( "Invalid new document URI: " + action.uri );
                        }
                        action.documentRecord = { path: newPath };
                        await action.finish();
                        return;
                    }
                }

                action.documentRecord = await databaseManager.readDocumentRecord( action.uri );
                await action.finish();
            } catch( error ) {
                await action.finish( error as Error );
            } finally {
                log.traceOut( "ReadDocumentRecordAction.StartState.onEnter()", action.uri );
            }
        }

        private readonly action: ReadDocumentRecordAction;
    }

    constructor( params: DocumentRecordActionParameters ) {
        super( "readDocumentRecordAction", params );
        this.startState = new ReadDocumentRecordAction.StartState( this );
    }

    result(): DatabaseRecord | undefined {
        return this.documentRecord;
    }

    protected readonly startState: AbstractState;

    private documentRecord?: DatabaseRecord;
}
