import { AbstractWriteDocumentRecordAction, WriteDocumentRecordActionParameters } from "./abstractWriteDocumentRecordAction";

export class UpdateDocumentRecordAction extends AbstractWriteDocumentRecordAction {
    constructor( params: WriteDocumentRecordActionParameters ) {
        super( "updateDocumentRecordAction", params );
    }

    protected async writeDocumentRecord(): Promise<void> {
        const document = this.databaseManager.databaseFactory().newDocumentFromUri( this.uri );
        if( document == null ) {
            throw new Error( "Invalid document URI: " + this.uri );
        }
        document.fromRecord( { ...this.documentRecord } );
        await document.update( true );
    }
}
