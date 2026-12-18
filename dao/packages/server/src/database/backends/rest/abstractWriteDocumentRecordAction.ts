import { AbstractState } from "@dao/common";
import { DatabaseRecord, log } from "@dao/database";
import { AbstractDocumentRecordAction, DocumentRecordActionParameters } from "./abstractDocumentRecordAction";

export type WriteDocumentRecordActionParameters = DocumentRecordActionParameters & {
    documentRecord: DatabaseRecord;
};

export abstract class AbstractWriteDocumentRecordAction extends AbstractDocumentRecordAction<DatabaseRecord> {

    private static StartState = class extends AbstractState {
        constructor( private readonly action: AbstractWriteDocumentRecordAction ) {
            super( { name: "Start", stateMachine: action } );
        }

        protected override async onEnter(): Promise<AbstractState> {
            await super.onEnter();
            const { action } = this;
            log.traceIn( "AbstractWriteDocumentRecordAction.StartState.onEnter()", action.sessionId, action.uri );
            try {
                await action.initializeDatabaseServices();
                const path = action.databaseManager.databaseFactory().uriToPath( action.uri );
                if( path == null || action.databaseManager.databaseFactory().documentId( action.uri ) === "new" ||
                    action.documentRecord.path !== path ) {
                    throw new Error( "Database record path does not match request URI" );
                }
                await action.writeDocumentRecord();
            } catch( error ) {
                action.setError( error as Error );
            } finally {
                log.traceOut( "AbstractWriteDocumentRecordAction.StartState.onEnter()", action.uri );
            }
            return action.finishState;
        }
    }

    protected constructor( name: string, params: WriteDocumentRecordActionParameters ) {
        super( name, params );
        this.documentRecord = params.documentRecord;
        this.startState = new AbstractWriteDocumentRecordAction.StartState( this );
    }

    result(): DatabaseRecord {
        return this.documentRecord;
    }

    protected abstract writeDocumentRecord(): Promise<void>;
    protected readonly startState: AbstractState;
    protected readonly documentRecord: DatabaseRecord;
}
