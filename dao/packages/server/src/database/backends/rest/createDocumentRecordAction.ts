import { AbstractWriteDocumentRecordAction, WriteDocumentRecordActionParameters } from "./abstractWriteDocumentRecordAction";

export class CreateDocumentRecordAction extends AbstractWriteDocumentRecordAction {
    constructor( params: WriteDocumentRecordActionParameters ) {
        super( "createDocumentRecordAction", params );
    }

    protected async writeDocumentRecord(): Promise<void> {
        await this.databaseManager.createDocumentRecord( this.uri, this.documentRecord );
    }
}
