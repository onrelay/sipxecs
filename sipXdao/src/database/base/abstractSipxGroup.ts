import { CollectionDatabase, GenericDatabaseDocument, Group } from "@dao/database";
import { SipxGroup, SipxGroupDocumentName } from "../spec/sipxGroup";

export class AbstractSipxGroup extends GenericDatabaseDocument implements SipxGroup {

    constructor( groupCollection : CollectionDatabase<Group>, documentPath? : string ) {

        super( SipxGroupDocumentName, groupCollection, documentPath );
    }

    fromXml( xml: string ): void {

        const id = this.extractXmlTag( xml, "id" );
        const name = this.extractXmlTag( xml, "name" );

        if( id != null ) {
            this.id.setValue( id );
        }

        if( name != null ) {
            this.name.setValue( name );
        }
    }

    toXml(): string {

        const id = this.id.value() ?? "";
        const name = this.name.value() ?? "";

        return "<group><id>" + id + "</id><name>" + name + "</name></group>";
    }

    private extractXmlTag( xml: string, tag: string ): string | undefined {

        const match = xml.match( new RegExp( "<" + tag + ">(.*?)</" + tag + ">", "s" ) );
        return match ? match[1].trim() : undefined;
    }
}
