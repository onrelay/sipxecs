import { AuthorizationType } from "@dao/common";
import { DatabaseEntity } from "../spec/databaseEntity";

export class DatabasePermissionDeniedError extends Error {
    constructor(
        readonly authorizationType: AuthorizationType,
        readonly databaseEntity: DatabaseEntity
    ) {
        super( "permissionDenied" );
        this.name = "DatabasePermissionDeniedError";
    }
}