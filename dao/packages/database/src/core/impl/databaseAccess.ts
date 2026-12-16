import { DatabaseAccessType, DatabaseOperationTypes } from "../defs/databaseOperationType";

export const DatabasePermissionDeniedError = "permissionDenied";

export class DatabaseAccess {

    constructor( allowList : boolean, allowCreate : boolean, allowRead : boolean, allowUpdate : boolean, allowDelete : boolean ) {

        this.allowList = allowList;

        this.allowCreate = allowCreate;

        this.allowRead = allowRead;

        this.allowUpdate = allowUpdate;

        this.allowDelete = allowDelete;
    }

    databaseAccessTypes() : DatabaseAccessType[] { 

        const databaseAccessTypes : DatabaseAccessType[] = [];

        if( this.allowList ) {
            databaseAccessTypes.push( DatabaseOperationTypes.List );
        }

        if( this.allowCreate ) {
            databaseAccessTypes.push( DatabaseOperationTypes.Create );
        }

        if( this.allowRead ) {
            databaseAccessTypes.push( DatabaseOperationTypes.Read ); 
        }

        if( this.allowUpdate ) {
            databaseAccessTypes.push( DatabaseOperationTypes.Update );
        }

        if( this.allowDelete ) {
            databaseAccessTypes.push( DatabaseOperationTypes.Delete );
        }
        
        return databaseAccessTypes;
    }


    all() : boolean {
        return this.allowList && this.allowCreate && this.allowRead && this.allowUpdate && this.allowDelete;
    }

    none() : boolean {
        return !this.allowList && !this.allowCreate && !this.allowRead && !this.allowUpdate && !this.allowDelete;
    }

    read() : boolean {
        return this.allowRead;
    }

    write() : boolean {
        return this.allowCreate && this.allowUpdate && this.allowDelete;
    }

    readOnly() : boolean {
        return !this.allowCreate && this.allowRead && !this.allowUpdate && !this.allowDelete;
    }

    writeOnly() : boolean {
        return this.allowCreate && !this.allowRead && this.allowUpdate && this.allowDelete;
    }

    static allowAll() : DatabaseAccess {
        return new DatabaseAccess( true, true, true, true, true );
    }

    static allowNone() : DatabaseAccess {
        return new DatabaseAccess( false, false, false, false, false );
    }

    static allowReadOnly() : DatabaseAccess {
        return new DatabaseAccess( true, false, true, false, false );
    }

    static allowWriteOnly() : DatabaseAccess {
        return new DatabaseAccess( true, true, false, true, true );
    }

    static allowUpdate() : DatabaseAccess {
        return new DatabaseAccess( true, false, true, true, false );
    }

    static fromDatabaseOperationTypes( databaseAccessTypes? : DatabaseAccessType[] ) : DatabaseAccess {
        return databaseAccessTypes == null ? DatabaseAccess.allowNone() :
         new DatabaseAccess( 
            databaseAccessTypes.includes( DatabaseOperationTypes.List ), 
            databaseAccessTypes.includes( DatabaseOperationTypes.Create ), 
            databaseAccessTypes.includes( DatabaseOperationTypes.Read ), 
            databaseAccessTypes.includes( DatabaseOperationTypes.Update ), 
            databaseAccessTypes.includes( DatabaseOperationTypes.Delete )            
        );
    }

    static merge( databaseAccess1 : DatabaseAccess, databaseAccess2 : DatabaseAccess ) : DatabaseAccess {

        return new DatabaseAccess(
            databaseAccess1.allowList && databaseAccess2.allowList,
            databaseAccess1.allowCreate && databaseAccess2.allowCreate,
            databaseAccess1.allowRead && databaseAccess2.allowRead,
            databaseAccess1.allowUpdate && databaseAccess2.allowUpdate,
            databaseAccess1.allowDelete && databaseAccess2.allowDelete
        );
    }

    readonly allowList : boolean;

    readonly allowCreate : boolean;

    readonly allowRead : boolean;

    readonly allowUpdate : boolean;

    readonly allowDelete : boolean;

}