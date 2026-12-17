import { GenericDatabaseSubdocument } from "../../core/impl/genericDatabaseSubdocument";
import { DatabaseObject } from "../../core/spec/databaseObject";
import { CountryPropertyImpl } from "../../properties/impl/countryPropertyImpl";
import { TextPropertyImpl } from "../../properties/impl/textPropertyImpl";
import { Address } from "../spec/address";

export class AddressImpl extends GenericDatabaseSubdocument implements Address {

    constructor( parent: DatabaseObject, key: string ) {
        super( "address", parent, key );
    }

    readonly address1 = new TextPropertyImpl( this );
    readonly address2 = new TextPropertyImpl( this );
    readonly city = new TextPropertyImpl( this );
    readonly postCode = new TextPropertyImpl( this );
    readonly state = new TextPropertyImpl( this );
    readonly country = new CountryPropertyImpl( this );
}
