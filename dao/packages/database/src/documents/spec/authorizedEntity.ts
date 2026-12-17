import { DatabaseDocument } from "../../core/spec/databaseDocument";
import { TextProperty } from "../../properties/spec/textProperty";
import { CollectionProperty } from "../../properties/spec/collectionProperty";
import { Key } from "./key";
import { Authorization, AuthorizationType } from "@dao/common";
import { DatabaseEntity } from "../../core/spec/databaseEntity";

export const AuthorizedEntityDocumentName = "entity";

export interface AuthorizedEntity extends DatabaseDocument {

    isAuthorized( authorizationType : AuthorizationType, namespace : string ) : boolean;

    allowList( databaseEntity : DatabaseEntity ) : boolean;
    allowCreate( databaseEntity : DatabaseEntity ) : boolean;
    allowRead( databaseEntity : DatabaseEntity ) : boolean;
    allowUpdate( databaseEntity : DatabaseEntity ) : boolean;
    allowDelete( databaseEntity : DatabaseEntity ) : boolean;

    readonly authorizations : Authorization[];

    readonly authId : TextProperty;

    readonly keys : CollectionProperty<Key>;
}
