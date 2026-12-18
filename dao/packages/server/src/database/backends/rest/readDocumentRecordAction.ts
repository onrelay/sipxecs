import { AbstractState, AuthorizationTypes } from "@dao/common";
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

        protected override async onEnter(): Promise<AbstractState> {
            await super.onEnter();
            const { action } = this;
            log.traceIn( "ReadDocumentRecordAction.StartState.onEnter()", action.sessionId, action.uri );

            try {
                await action.initializeDatabaseServices();

                const databaseDocument =
                    await action.databaseManager.databaseFactory().documentFromUri( action.uri );

                if( databaseDocument?.isNew() ) {
                    action.databaseManager.requireAuthorization( AuthorizationTypes.Create, databaseDocument.collectionDatabase );
                    const documentId = await action.databaseManager.newDocumentRecordId( databaseDocument.collectionDatabase );
                    databaseDocument.id.setValue( documentId );
                }
                action.documentRecord = await databaseDocument?.toRecord();
            } catch( error ) {
                action.setError( error as Error );
            } finally {
                log.traceOut( "ReadDocumentRecordAction.StartState.onEnter()", action.uri );
            }
            return action.finishState;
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
