import {
    CollectionDatabase,
    GenericDatabaseDocument,
    Setting,
    TextProperty,
    TextPropertyImpl
} from "@dao/database";
import { SipxSetting, SipxSettingDocumentName } from "../spec/sipxSetting";

export class SipxSettingImpl extends GenericDatabaseDocument implements SipxSetting {

    constructor(
        collectionDatabase : CollectionDatabase<Setting>,
        documentPath? : string ) {

        super( SipxSettingDocumentName, collectionDatabase as CollectionDatabase<any>, documentPath );

        this.key = new TextPropertyImpl( this );
        this.value = new TextPropertyImpl( this );
    }

    readonly key : TextProperty;

    readonly value : TextProperty;
}
