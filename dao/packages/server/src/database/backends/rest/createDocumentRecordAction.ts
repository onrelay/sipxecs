import { AbstractWriteDocumentRecordAction, WriteDocumentRecordActionParameters } from "./abstractWriteDocumentRecordAction";

export class CreateDocumentRecordAction extends AbstractWriteDocumentRecordAction {
    constructor( params: WriteDocumentRecordActionParameters ) {
        super( "createDocumentRecordAction", params );
    }

    protected async writeDocumentRecord(): Promise<void> {
        const document = this.databaseManager.databaseFactory().newDocumentFromUri( this.uri );
        if( document == null ) {
            throw new Error( "Invalid document URI: " + this.uri );
        }
        document.fromRecord( { ...this.documentRecord } );
        await document.create();
    }
}
