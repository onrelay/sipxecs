import { AbstractWriteDocumentRecordAction, WriteDocumentRecordActionParameters } from "./abstractWriteDocumentRecordAction";

export class UpdateDocumentRecordAction extends AbstractWriteDocumentRecordAction {
    constructor( params: WriteDocumentRecordActionParameters ) {
        super( "updateDocumentRecordAction", params );
    }

    protected async writeDocumentRecord(): Promise<void> {
        const existingRecord = await this.databaseManager.readDocumentRecord( this.uri );
        if( existingRecord == null ||
            existingRecord.path !== this.databaseManager.databaseFactory().uriToPath( this.uri ) ) {
            throw new Error( "Document does not exist at requested path" );
        }
        await this.databaseManager.updateDocumentRecord( this.uri, this.documentRecord );
    }
}
