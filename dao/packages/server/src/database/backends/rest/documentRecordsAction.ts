import { AbstractState } from "@dao/common";
import { DatabaseFilter, DatabaseRecord, log } from "@dao/database";
import {
    AbstractDocumentRecordAction,
    DocumentRecordActionParameters
} from "./abstractDocumentRecordAction";

export class DocumentRecordsAction extends AbstractDocumentRecordAction<Map<string, DatabaseRecord>> {

    private static StartState = class extends AbstractState {
        constructor( action: DocumentRecordsAction ) {
            super( { name: "Start", stateMachine: action } );
            this.action = action;
        }

        protected override async onEnter(): Promise<AbstractState> {
            await super.onEnter();
            const { action } = this;
            log.traceIn( "DocumentRecordsAction.StartState.onEnter()", action.sessionId, action.uri );

            try {
                await action.initializeDatabaseServices();
                const databaseManager = action.databaseManager;
                const database = databaseManager.databaseFactory().databaseFromUri( action.uri );
                if( database == null ) {
                    throw new Error( "Invalid database URI: " + action.uri );
                }

                const documents = await database.documents( action.databaseFilters );
                for( const [uri, document] of documents ) {
                    action.documentRecords.set( uri, await document.toRecord() );
                }
            } catch( error ) {
                action.setError( error as Error );
            } finally {
                log.traceOut( "DocumentRecordsAction.StartState.onEnter()", action.uri );
            }
            return action.finishState;
        }

        private readonly action: DocumentRecordsAction;
    }

    constructor( params: DocumentRecordActionParameters & {
        databaseFilters?: DatabaseFilter[];
    } ) {
        super( "documentRecordsAction", params );
        this.databaseFilters = params.databaseFilters;
        this.startState = new DocumentRecordsAction.StartState( this );
    }

    result(): Map<string, DatabaseRecord> {
        return this.documentRecords;
    }

    readonly databaseFilters?: DatabaseFilter[];

    protected readonly startState: AbstractState;

    private documentRecords = new Map<string, DatabaseRecord>();
}
