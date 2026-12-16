import { AbstractState } from "@dao/common";
import { log } from "@dao/database";
import {
    AbstractDocumentRecordAction,
    DocumentRecordActionParameters
} from "./abstractDocumentRecordAction";

export class DeleteDocumentRecordAction extends AbstractDocumentRecordAction<boolean> {

    private static StartState = class extends AbstractState {
        constructor( action: DeleteDocumentRecordAction ) {
            super( { name: "Start", stateMachine: action } );
            this.action = action;
        }

        protected override async onEnter(): Promise<void> {
            await super.onEnter();
            const { action } = this;
            log.traceIn( "DeleteDocumentRecordAction.StartState.onEnter()", action.sessionId, action.uri );

            try {
                await action.initializeDatabaseServices();
                const databaseManager = action.databaseManager;
                const record = await databaseManager.readDocumentRecord( action.uri );
                if( record != null &&
                    record.path === databaseManager.databaseFactory().uriToPath( action.uri ) ) {
                    action.deleted = await databaseManager.deleteDocumentRecord( action.uri );
                }
                await action.finish();
            } catch( error ) {
                await action.finish( error as Error );
            } finally {
                log.traceOut( "DeleteDocumentRecordAction.StartState.onEnter()", action.uri );
            }
        }

        private readonly action: DeleteDocumentRecordAction;
    }

    constructor( params: DocumentRecordActionParameters ) {
        super( "deleteDocumentRecordAction", params );
        this.startState = new DeleteDocumentRecordAction.StartState( this );
    }

    result(): boolean {
        return this.deleted;
    }

    protected readonly startState: AbstractState;

    private deleted = false;
}
