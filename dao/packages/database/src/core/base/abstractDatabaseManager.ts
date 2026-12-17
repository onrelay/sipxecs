import { DatabaseRecord } from "../types/databaseRecord";
import { AbstractObservable, AuthorizationType, AuthorizationTypes, Monitor, Observation } from "@dao/common";
import { DatabaseManager } from "../spec/databaseManager";
import { DatabaseConverter } from "../spec/databaseConverter";
import { CollectionDatabase } from "../spec/collectionDatabase";
import { DatabaseDocument, EndDatePropertyKey } from "../spec/databaseDocument";
import { DatabaseProperty } from "../spec/databaseProperty";
import { CollectionGroupDatabase } from "../spec/collectionGroupDatabase";
import { Database } from "../spec/database";
import { ReferenceHandle } from "../impl/referenceHandle";
import { log } from "../impl/genericDatabaseService";
import { ChangesCollection } from "../spec/databaseService";
import { ChangeTypes } from "../defs/changeType";
import { Change, ChangeTypePropertyKey } from "../../documents/spec/change";
import { DatabaseFilter } from "../types/databaseFilter";
import { Comparators } from "../defs/comparator";
import { PropertyTypes } from "../defs/propertyType";
import { PropertiesSelector } from "../types/propertiesSelector";
import { CollectionProperty } from "../../properties/spec/collectionProperty";
import { DatabaseTypes } from "../defs/databaseType";
import { DatabaseFactory } from "../spec/databaseFactory";
import { DatabasePermissionDeniedError } from "../impl/databasePermissionDeniedError";
import { DatabaseEntity } from "../spec/databaseEntity";
import { DatabaseObject } from "../spec/databaseObject";
import { DatabaseSubdocument } from "../spec/databaseSubdocument";
import { SubdocumentProperty } from "../../properties/spec/subdocumentProperty";

function recordsEqual( first: unknown, second: unknown ): boolean {
    if( first === second || (first == null && second == null) ) {
        return true;
    }
    if( Array.isArray( first ) && Array.isArray( second ) ) {
        return first.length === second.length && first.every( (value, index) => recordsEqual( value, second[index] ) );
    }
    if( first instanceof Date && second instanceof Date ) {
        return first.getTime() === second.getTime();
    }
    if( first == null || second == null || typeof first !== "object" || typeof second !== "object" ||
        Array.isArray( first ) || Array.isArray( second ) ) {
        return false;
    }
    const firstRecord = first as DatabaseRecord;
    const secondRecord = second as DatabaseRecord;
    const keys = new Set( [...Object.keys( firstRecord ), ...Object.keys( secondRecord )] );
    return [...keys].every( key => recordsEqual( firstRecord[key], secondRecord[key] ) );
}

export abstract class AbstractDatabaseManager extends AbstractObservable implements DatabaseManager {

    constructor( params: { 
        clientEncryption : boolean,
        useArchive: boolean,
        nestedCollections? : boolean,
        collectionGroups? : boolean,
        converter : DatabaseConverter
     } ) {

        super();

        //log.traceIn( "constructor()");

        try {

            this.nestedCollections = params.nestedCollections ?? true;

            this.collectionGroups = params.collectionGroups ?? true;

            this.clientEncryption = params.clientEncryption;

            this.useArchive = params.useArchive;

            this.converter = params.converter;

            //log.traceOut( "constructor()");

        } catch( error ) {
            log.warn( "constructor()", "Error initializing database manager", error );

            throw error;
        }
    }

    authorize( authorizationType : AuthorizationType, databaseEntity : DatabaseEntity ) : boolean {

        log.traceIn( "authorize()", authorizationType, "namespace", databaseEntity.namespace() );

        try {

            const authorizedEntity = this.databaseFactory().databaseService.authorizedEntity();

            const result = authorizedEntity != null &&  databaseEntity.namespace() != null &&
                authorizedEntity.isAuthorized( authorizationType, databaseEntity.namespace() );

            log.traceOut( "authorize()", authorizationType, "namespace", databaseEntity.namespace(), result );
            return result;

        } catch( error ) {

            log.warn( "Error authorizing", authorizationType, databaseEntity.namespace(), error );

            throw error;
        }
    }

    requireAuthorization( authorizationType : AuthorizationType, databaseEntity : DatabaseEntity ) : void {
        if( !this.authorize( authorizationType, databaseEntity ) ) {
            throw new DatabasePermissionDeniedError( authorizationType, databaseEntity );
        }
    }

    private requirePropertyChanges(
        databaseObject: DatabaseObject, previousObject: DatabaseObject,
        previousRecord: DatabaseRecord, nextRecord: DatabaseRecord
    ): boolean {
        let changed = false;
        for( const [key, property] of databaseObject.properties() ) {
        const previousValue = previousRecord[key];
        const nextValue = nextRecord[key];
        if( recordsEqual( previousValue, nextValue ) ) {
            continue;
        }
        const previousProperty = previousObject.property( key );
        if( previousProperty == null ) {
            throw new Error( "Stored document property is not available: " + property.namespace() );
        }
        if( property.type === PropertyTypes.Subdocument &&
            (previousValue == null || (typeof previousValue === "object" && !Array.isArray( previousValue ))) &&
            (nextValue == null || (typeof nextValue === "object" && !Array.isArray( nextValue ))) ) {
            const subdocument = (property as SubdocumentProperty<DatabaseSubdocument>).subdocument();
            const previousSubdocument = (previousProperty as SubdocumentProperty<DatabaseSubdocument>).subdocument();
            if( subdocument == null || previousSubdocument == null ) {
                throw new Error( "Changed subdocument is not available: " + property.namespace() );
            }
            changed = this.requirePropertyChanges( subdocument, previousSubdocument,
                (previousValue ?? {}) as DatabaseRecord, (nextValue ?? {}) as DatabaseRecord ) || changed;
        } else {
            let oldValue = previousValue;
            let newValue = nextValue;
            if( property.encrypted() ) {
                if( property.compareTo( previousProperty ) === 0 ) {
                    continue;
                }
                oldValue = previousProperty.value( true );
                newValue = property.value( true );
            }
            const operation = oldValue == null ? AuthorizationTypes.Create :
                newValue == null ? AuthorizationTypes.Delete : AuthorizationTypes.Update;
            this.requireAuthorization( operation, property );
            changed = true;
        }
        }
        return changed;
    }

    private propertyRecord(
        documentPath: string, property: DatabaseProperty<any>, document: DatabaseDocument, record: DatabaseRecord
    ): { record: DatabaseRecord; property: DatabaseProperty<any> } {
        if( property.databaseManager() !== this ||
        !this.databaseFactory().equalUris( property.parentDocument().path(), documentPath ) ) {
        throw new Error( "Database property does not belong to the requested document" );
        }
        const parentKeys: string[] = [];
        let parent = property.parent;
        if( parent.property( property.key() ) !== property ) {
        throw new Error( "Database property is not owned by its parent" );
        }
        while( parent.parent != null ) {
        const child = parent;
        const owner = parent.parent;
        const parentProperty = [...owner.properties().values()].find( candidate =>
            candidate.type === PropertyTypes.Subdocument &&
            (candidate as SubdocumentProperty<DatabaseSubdocument>).subdocument() === child
        );
        if( parentProperty == null ) {
            throw new Error( "Unsupported database property parent" );
        }
        parentKeys.unshift( parentProperty.key() );
        parent = owner;
        }
        let result = record;
        let storedParent: DatabaseObject = document;
        for( const key of parentKeys ) {
        const value = result[key];
        if( value == null || typeof value !== "object" || Array.isArray( value ) ) {
            throw new Error( "Database property parent is not available: " + key );
        }
        const storedProperty = storedParent.property( key );
        if( storedProperty == null || storedProperty.type !== PropertyTypes.Subdocument ) {
            throw new Error( "Stored database property parent is not available: " + key );
        }
        const storedSubdocument = (storedProperty as SubdocumentProperty<DatabaseSubdocument>).subdocument();
        if( storedSubdocument == null ) {
            throw new Error( "Stored database subdocument is not available: " + key );
        }
        storedParent = storedSubdocument;
        result = value as DatabaseRecord;
        }
        const storedProperty = storedParent.property( property.key() );
        if( storedProperty == null || storedProperty.type !== property.type ) {
        throw new Error( "Stored database property is not available: " + property.key() );
        }
        return { record: result, property: storedProperty };
    }

    async documents( collectionDatabase : CollectionDatabase<DatabaseDocument>, documentPaths : string[] ) : Promise<Map<string,DatabaseDocument>> {

        log.traceIn( "("+collectionDatabase.collectionName()+")", "documents()", documentPaths );

        try {
            collectionDatabase.requireListAccess();
            this.requireAuthorization( AuthorizationTypes.Read, collectionDatabase );

            let initialResult = new Map<string,DatabaseDocument>();

            if( documentPaths != null ) {
                await Promise.all( documentPaths.map( async documentPath => {
                    const databaseDocument = collectionDatabase.newDocument( documentPath );
                    await this.readDocument( collectionDatabase, databaseDocument );
                    if( this.authorize( AuthorizationTypes.List, databaseDocument ) ) {
                        initialResult.set( documentPath, databaseDocument );
                    }
                } ) );
            }

            log.traceOut( "("+collectionDatabase.collectionName()+")", "documents()", initialResult );
            return initialResult;
            
        } catch( error ) {

            log.warn( "Error reading documents", collectionDatabase.collectionName(), error );
            
            throw error;
        }
    }


    async addProperty( collectionDatabase : CollectionDatabase<DatabaseDocument>, 
        documentPath : string,
        property : DatabaseProperty<any> ): Promise<void> {

        try {
            log.traceIn( "("+collectionDatabase.collectionName()+")", "addProperty()", );

            let storedDocument = collectionDatabase.newDocument( documentPath );

            if( !await this.readDocument( collectionDatabase, storedDocument ) ) {
                throw new Error( "No document found at: " + documentPath );
            }

            let storedDocumentData = await storedDocument.toRecord();

            const storedProperty = this.propertyRecord( documentPath, property, storedDocument, storedDocumentData );
            const propertyRecord = storedProperty.record;
            const previousValue = propertyRecord[property.key()];
            const nextPropertyRecord: DatabaseRecord = {};
            await property.toRecord( nextPropertyRecord );
            if( !recordsEqual( previousValue, nextPropertyRecord[property.key()] ) &&
                (!property.encrypted() || property.compareTo( storedProperty.property ) !== 0) ) {
                this.requireAuthorization( AuthorizationTypes.Create, property );
            }
            if( nextPropertyRecord[property.key()] == null ) {
                delete propertyRecord[property.key()];
            } else {
                propertyRecord[property.key()] = nextPropertyRecord[property.key()];
            }

            storedDocument.fromRecord( storedDocumentData );

            await this.updateDocument( collectionDatabase, storedDocument );
    
            log.traceOut( "("+collectionDatabase.collectionName()+")", "addProperty()" );

        } catch( error ) {

            log.warn( "("+collectionDatabase.collectionName()+")", "addProperty()", "Error reading database property", error );

            throw error;
        }
    }

    async readProperty( collectionDatabase : CollectionDatabase<DatabaseDocument>, 
        documentPath : string,
        property : DatabaseProperty<any>): Promise<void> {

        try {
            log.traceIn( "("+collectionDatabase.collectionName()+")", "readProperty()", );

            let storedDocument = collectionDatabase.newDocument( documentPath );

            if( !await this.readDocument( collectionDatabase, storedDocument ) ) {
                throw new Error( "No document found at: " + documentPath );
            }

            let storedDocumentData = await storedDocument.toRecord();

            const propertyRecord = this.propertyRecord( documentPath, property, storedDocument, storedDocumentData ).record;
            this.requireAuthorization( AuthorizationTypes.Read, property );
            property.fromRecord( propertyRecord );

            log.traceOut( "("+collectionDatabase.collectionName()+")", "readProperty()" );

        } catch( error ) {

            log.warn( "("+collectionDatabase.collectionName()+")", "addProperty()", "Error reading database property", error );

            throw error;
        }

    }

    async updateProperty( collectionDatabase : CollectionDatabase<DatabaseDocument>, 
        documentPath : string,
        property : DatabaseProperty<any>): Promise<void> {

        try {
            log.traceIn( "("+collectionDatabase.collectionName()+")", "updateProperty()", );

            let storedDocument = collectionDatabase.newDocument( documentPath );

            if( !await this.readDocument( collectionDatabase, storedDocument ) ) {
                throw new Error( "No document found at: " + documentPath );
            }

            let storedDocumentData = await storedDocument.toRecord();

            const storedProperty = this.propertyRecord( documentPath, property, storedDocument, storedDocumentData );
            const propertyRecord = storedProperty.record;
            const previousValue = propertyRecord[property.key()];
            const nextPropertyRecord: DatabaseRecord = {};
            await property.toRecord( nextPropertyRecord );
            if( !recordsEqual( previousValue, nextPropertyRecord[property.key()] ) &&
                (!property.encrypted() || property.compareTo( storedProperty.property ) !== 0) ) {
                this.requireAuthorization( AuthorizationTypes.Update, property );
            }
            if( nextPropertyRecord[property.key()] == null ) {
                delete propertyRecord[property.key()];
            } else {
                propertyRecord[property.key()] = nextPropertyRecord[property.key()];
            }

            storedDocument.fromRecord( storedDocumentData )

            await this.updateDocument( collectionDatabase, storedDocument );
    
            log.traceOut( "("+collectionDatabase.collectionName()+")", "updateProperty()" );

        } catch( error ) {

            log.warn( "("+collectionDatabase.collectionName()+")", "updateProperty()", "Error updating database property", error );

            throw error;
        }      
    }

    async removeProperty( collectionDatabase : CollectionDatabase<DatabaseDocument>, 
        documentPath : string,
        property : DatabaseProperty<any> ): Promise<void> {

        try {
            log.traceIn( "("+collectionDatabase.collectionName()+")", "updateProperty()", );

            let storedDocument = collectionDatabase.newDocument( documentPath );

            if( !await this.readDocument( collectionDatabase, storedDocument ) ) {
                throw new Error( "No document found at: " + documentPath );
            }

            let storedDocumentData = await storedDocument.toRecord();

            const propertyRecord = this.propertyRecord( documentPath, property, storedDocument, storedDocumentData ).record;
            if( propertyRecord[property.key()] != null ) {
                this.requireAuthorization( AuthorizationTypes.Delete, property );
            }
            delete propertyRecord[property.key()];

            storedDocument.fromRecord( storedDocumentData )

            await this.updateDocument( collectionDatabase, storedDocument );
    
            log.traceOut( "("+collectionDatabase.collectionName()+")", "updateProperty()" );

        } catch( error ) {

            log.warn( "("+collectionDatabase.collectionName()+")", "updateProperty()", "Error updating database property", error );

            throw error;
        }      
    }

    protected async monitor( newMonitor : Monitor): Promise<void> {

        throw new Error( "Database should be monitored via a collection or collection group")
    }

    protected async release(observationFilter?: Observation[], objectIdsFilter?: string[]): Promise<void> {
        throw new Error( "Database should be monitored via a collection or collection group") 
    } 

    isMonitoringDatabase( database : Database<DatabaseDocument> ) : boolean {

        log.traceIn( "("+database.collectionName()+")", "isMonitoringDatabase()" );

        let databaseMonitors;

        if( database.databaseType == DatabaseTypes.Collection ) {

            databaseMonitors = this._collectionMonitors;
        }
        else if( database.databaseType == DatabaseTypes.CollectionGroup ) {

            databaseMonitors = this._collectionGroupMonitors;
        }
        else {
            log.warn( "Database type cannot be monitored " + database.databaseType );
            return false;
        }

        const result = databaseMonitors.get(database.uri()) !== undefined;

        log.traceOut( "("+database.collectionName()+")", "isMonitoringDatabase()", result );
        return result;
    }

    async monitorCollection( collectionDatabase : CollectionDatabase<DatabaseDocument> ): Promise<void> {
        await this.monitorDatabase( collectionDatabase );
    }

    async releaseCollection( collectionDatabase : CollectionDatabase<DatabaseDocument> ): Promise<void> {
        await this.releaseDatabase( collectionDatabase );
    }

    isMonitoringCollection( collectionDatabase : CollectionDatabase<DatabaseDocument> ): boolean {
        return this.isMonitoringDatabase( collectionDatabase );
    }

    async monitorCollectionGroup( collectionGroupDatabase : CollectionGroupDatabase<DatabaseDocument> ): Promise<void> {
        await this.monitorDatabase( collectionGroupDatabase );
    }

    async releaseCollectionGroup( collectionGroupDatabase : CollectionGroupDatabase<DatabaseDocument> ): Promise<void> {
        await this.releaseDatabase( collectionGroupDatabase );
    }

    isMonitoringCollectionGroup( collectionGroupDatabase : CollectionGroupDatabase<DatabaseDocument> ): boolean {
        return this.isMonitoringDatabase( collectionGroupDatabase );
    }


    isMonitoringDocument( collectionDatabase : CollectionDatabase<DatabaseDocument>, uri : string ) : boolean {

        log.traceIn( "("+collectionDatabase.collectionName()+")", "isMonitoringDocument()", uri );

        let result = false;

        const collectionDocumentMonitors = this._documentMonitors.get(collectionDatabase.path());

        if( collectionDocumentMonitors != null ) {

            result = collectionDocumentMonitors.get( uri ) != null;
        }

        log.traceOut( "("+collectionDatabase.collectionName()+")", "isMonitoringDocument()", result );
        return result;
    }

    documentWithProperty( database : Database<DatabaseDocument>, 
        key : string, 
        value : string ) : Promise<DatabaseDocument | undefined> {

        const properties = new Map<string,string>();
        
        properties.set( key, value );

        return this.documentWithProperties( database, properties );

    }

    async documentWithProperties( 
        database : Database<DatabaseDocument>, 
        properties : Map<string,string> ) : Promise<DatabaseDocument | undefined> {

        log.traceIn( "documentWithProperties()", database.path(), [...properties.keys()] );

        try {
            let databaseDocuments = await this.documentsWithProperties( database, properties);

            if( databaseDocuments == null || databaseDocuments.size === 0 ) {

                log.traceOut( "documentWithProperties()", "Not found");
                return undefined;
            }

            if( databaseDocuments.size > 1 ) {
                throw new Error( "Multiple documents with properties: [" + {properties} + "]");
            }

            log.traceOut( "documentWithProperties()", database.path() );
            return Array.from( databaseDocuments.values()! )![0]!;

        } catch( error ) {

            log.warn( "Error reading document with property", error );
            
            throw new Error( "Error querying database database: " + (error as any).message );
        }
    }

    documentsWithProperty( database : Database<DatabaseDocument>, 
        key : string, 
        value : string ) : Promise<Map<string,DatabaseDocument>> {

        const properties = new Map<string,string>();
        
        properties.set( key, value );

        return this.documentsWithProperties( database, properties ); 
    }
 
    async collectionGroup( collectionGroupDatabase : CollectionGroupDatabase<DatabaseDocument>, databaseFilters?: DatabaseFilter[] ): Promise<Map<string,DatabaseDocument>> {
        
        log.traceIn( "("+collectionGroupDatabase.collectionName()+")", "collectionGroup()");

        try {

            collectionGroupDatabase.requireListAccess();
            this.requireAuthorization( AuthorizationTypes.Read, collectionGroupDatabase );

            let result = new Map<string,DatabaseDocument>();

            const documentRecords = await this.documentRecords( collectionGroupDatabase, databaseFilters );

            if( documentRecords != null ) {

                await Promise.all( Array.from( documentRecords.entries() ).map( async ([documentUri, documentRecord]) => {
                    const databaseDocument = await this.databaseFactory().documentFromRecord( documentUri, documentRecord );
                    if( databaseDocument == null ) {
                        throw new Error( "Unable to read document from data: " + documentUri );
                    }
                    if( this.authorize( AuthorizationTypes.List, databaseDocument ) ) {
                        result.set( documentUri, databaseDocument );
                    }
                } ) );
            }

            log.traceOut( "("+collectionGroupDatabase.collectionName()+")", "collectionGroup()", result.size );
            return result; 

        } catch( error ) {

            log.warn( "Error reading collection group", error );

            throw error;
        }
    }

    async groupReferenceHandles( collectionGroupDatabase : CollectionGroupDatabase<DatabaseDocument> ): Promise<Map<string,ReferenceHandle<DatabaseDocument>>> {
        
        log.traceIn( "("+collectionGroupDatabase.collectionName()+")", "referenceHandles()");

        try {
            collectionGroupDatabase.requireListAccess();
            this.requireAuthorization( AuthorizationTypes.Read, collectionGroupDatabase );

            let result = new Map<string,ReferenceHandle<DatabaseDocument>>();

            const documentRecords = await this.documentRecords( collectionGroupDatabase );

            if( documentRecords != null ) {

                await Promise.all( Array.from( documentRecords.entries() ).map( async documentRecordEntry => { 

                    try {
                        const documentPath = documentRecordEntry[0];
                        const rawDatabaseDocument = documentRecordEntry[1];

                        const databaseDocument = 
                            await this.databaseFactory().documentFromRecord( 
                                documentPath, rawDatabaseDocument ) as DatabaseDocument;

                        if (databaseDocument == null) {    
                            throw new Error("Unable to read document from data: " + rawDatabaseDocument);
                        } 

                        if( this.authorize( AuthorizationTypes.List, databaseDocument ) ) {
                            result.set( documentPath, databaseDocument.referenceHandle() );
                        }


                    } catch (error) {
                        log.warn("Error reading document snapshot", error);
                    }               
                }));
            }

            log.traceOut( "("+collectionGroupDatabase.collectionName()+")", "referenceHandles()", result.size );
            return result; 

        } catch( error ) {

            log.warn( "Error reading reference handles", error );

            throw error;
        }
    }
    
    async collection( collectionDatabase : CollectionDatabase<DatabaseDocument>, databaseFilters?: DatabaseFilter[] ): Promise<Map<string,DatabaseDocument>> {
        
        log.traceIn( "("+collectionDatabase.collectionName()+")", "collection()");

        try {

            collectionDatabase.requireListAccess();
            this.requireAuthorization( AuthorizationTypes.Read, collectionDatabase );

            let result = new Map<string,DatabaseDocument>();

            const documentRecords = await this.documentRecords( collectionDatabase, databaseFilters );

            if( documentRecords != null ) {

                await Promise.all( Array.from( documentRecords.entries() ).map( async ([documentPath, record]) => {
                    const databaseDocument = await this.databaseFactory().documentFromRecord( documentPath, record );
                    if( databaseDocument == null ) {
                        throw new Error( "Unable to read document from data: " + documentPath );
                    }
                    result.set( documentPath, databaseDocument );
                } ) );
            }

            log.traceOut( "("+collectionDatabase.collectionName()+")", "collection()", result.size );
            return collectionDatabase.listableDocuments( result );

        } catch( error ) {

            log.warn( "Error reading collection", error );

            throw error;
        }
    }

    async referenceHandles( collectionDatabase : CollectionDatabase<DatabaseDocument> ): Promise<Map<string,ReferenceHandle<DatabaseDocument>>> {
        
        log.traceIn( "("+collectionDatabase.collectionName()+")", "referenceHandles()");

        try {

            collectionDatabase.requireListAccess();
            this.requireAuthorization( AuthorizationTypes.Read, collectionDatabase );

            let result = new Map<string,ReferenceHandle<DatabaseDocument>>();

            const documentRecords = await this.documentRecords( collectionDatabase );

            if( documentRecords != null ) {

                await Promise.all( Array.from( documentRecords.entries() ).map( async documentRecordEntry => { 

                    try {
                        const documentPath = documentRecordEntry[0];
                        const rawDatabaseDocument = documentRecordEntry[1];

                        const databaseDocument = 
                            await this.databaseFactory().documentFromRecord(
                                documentPath, rawDatabaseDocument) as DatabaseDocument;
    
                        if (databaseDocument == null) {    
                            throw new Error("Unable to read document from data: " + rawDatabaseDocument);
                        } 

                        if( this.authorize( AuthorizationTypes.List, databaseDocument ) ) {
                            result.set( databaseDocument.path(), databaseDocument.referenceHandle() );
                        }

                    } catch (error) {
                        log.warn("Error reading document snapshot", error);
                    }               
                })); 
            }

            log.traceOut( "("+collectionDatabase.collectionName()+")", "referenceHandles()", result.size );
            return result; 

        } catch( error ) {

            log.warn( "Error reading reference handles", error );

            throw error;
        }
    }
 
    async createDocument( collectionDatabase : CollectionDatabase<DatabaseDocument>, databaseDocument : DatabaseDocument ): Promise<DatabaseDocument> {
        log.traceIn( "("+collectionDatabase.collectionName()+")", "createDocument()", databaseDocument.referenceHandle().path);

        try {
            this.requireAuthorization( AuthorizationTypes.Create, collectionDatabase );

            this.requireAuthorization( AuthorizationTypes.Create, databaseDocument );

            if( collectionDatabase.owner() != null ) {

                const ownerDatabaseDocumentRecord = await this.readDocumentRecord( collectionDatabase.owner()!.uri() );
   
                if( ownerDatabaseDocumentRecord == null ) {
                    throw new Error( "Owner of collection does not exist: " + collectionDatabase.owner()!.path() )
                }
            }

            if( databaseDocument.id.value() != null ) {
            
                const existingDatabaseDocumentRecord = await this.readDocumentRecord( databaseDocument.uri() );
    
                if( existingDatabaseDocumentRecord != null ) {
                    throw new Error( "Document already exists with ID: " + databaseDocument.id.value() )
                }
            }
            else {
                const documentId = await this.newDocumentRecordId( collectionDatabase );

                if( documentId == null ) {
                    throw new Error( "Error getting new document ID");
                }

                databaseDocument.id.setValue( documentId );
            }

            const now = new Date();

            if( databaseDocument.startDate.value() == null ) {

                const trackChanges = databaseDocument.startDate.trackChanges;
                
                databaseDocument.startDate.trackChanges = false;
                
                databaseDocument.startDate.setValue( now );

                databaseDocument.startDate.trackChanges = trackChanges;

            }

            databaseDocument.lastChangedAt.setValue( now );

            databaseDocument.archived.setValue( false ); 
            
            let documentRecord = await databaseDocument.toRecord();

            //log.debug( "("+collectionDatabase.collectionName()+")", "documentData", documentData );

            await this.createDocumentRecord( databaseDocument.uri(), documentRecord );

            log.traceOut( "("+collectionDatabase.collectionName()+")", "createDocument()", "resolved:", databaseDocument.referenceHandle().path);
            return databaseDocument ;

        } catch( error ) {

            log.warn( "Error creating document", error );

            throw error;
        };
    }

    async readDocument( collectionDatabase : CollectionDatabase<DatabaseDocument>, databaseDocument: DatabaseDocument): Promise<boolean> {
        
        //log.traceIn( "readDocument()", databaseDocument.referenceHandle().title);

        try {
            this.requireAuthorization( AuthorizationTypes.Read, databaseDocument );

            if( databaseDocument.id.value() == null  ) {
                throw new Error( "documentNotCreated" );
            }

            const documentId = databaseDocument.id.value()!;
            
            const documentRecord = await this.readDocumentRecord( databaseDocument.uri() );

            if( documentRecord == null ) {
                log.warn( "readDocument()", "Document record could not be read", databaseDocument.referenceHandle().path);
                return false;
            }
                
            databaseDocument.fromRecord( documentRecord );

            databaseDocument.id.setValue( documentId );

            //log.traceOut( "readDocument()", "read:", databaseDocument.referenceHandle().title);
            return true;

        } catch( error ) {

            log.warn( "Error reading document", error );

            throw error;
        }
    }

    async updateDocument( collectionDatabase : CollectionDatabase<DatabaseDocument>, 
        databaseDocument: DatabaseDocument,
        force? : boolean ): Promise<boolean> {
        
        log.traceIn( "("+collectionDatabase.collectionName()+")", "updateDocument(", databaseDocument.referenceHandle().path + ")", {force} );

        try {

            if( databaseDocument.id.value() == null || databaseDocument.id.value()!.length === 0 ) {
                throw new Error( "documentNotCreated");
            }

            const existingDatabaseDocumentRecord = await this.readDocumentRecord( databaseDocument.uri() ); 

            if( existingDatabaseDocumentRecord == null ) {
                throw new Error( "No document found at: " + databaseDocument.path() )
            }

            const storedDocument = collectionDatabase.newDocument( databaseDocument.uri() );
            storedDocument.fromRecord( existingDatabaseDocumentRecord );
            const previousRecord = await storedDocument.toRecord( true );
            const nextRecord = await databaseDocument.toRecord( true );
            let changed = this.requirePropertyChanges( databaseDocument, storedDocument, previousRecord, nextRecord );
            for( const key of new Set( [...Object.keys( previousRecord ), ...Object.keys( nextRecord )] ) ) {
                if( databaseDocument.property( key ) == null && !recordsEqual( previousRecord[key], nextRecord[key] ) ) {
                    this.requireAuthorization( AuthorizationTypes.Update, databaseDocument );
                    changed = true;
                }
            }

            let documentRecord = await databaseDocument.toRecord( force );

            if( !changed ) {
                //log.debug( "("+collectionDatabase.collectionName()+")", "no change" );
                return false;
            }

            databaseDocument.lastChangedAt.setValue( new Date() );

            databaseDocument.archived.setValue( false );
            
            documentRecord = await databaseDocument.toRecord( force );

            //log.debug( "("+collectionDatabase.collectionName()+")", {documentRecord} );

            await this.updateDocumentRecord( databaseDocument.uri(), documentRecord );

            log.traceOut( "("+collectionDatabase.collectionName()+")", "updateDocument()", databaseDocument.referenceHandle().path );
            return true;

        } catch( error ) {

            log.warn( "Error updating document", collectionDatabase.collectionName(), error );
            
            throw error;
        }
    }

    async deleteDocument( collectionDatabase : CollectionDatabase<DatabaseDocument>, databaseDocument : DatabaseDocument ): Promise<boolean> {
        
        log.traceIn( "("+collectionDatabase.collectionName()+")", "deleteDocument()", databaseDocument.referenceHandle().path );

        try {

            this.requireAuthorization( AuthorizationTypes.Delete, collectionDatabase );

            this.requireAuthorization( AuthorizationTypes.Delete, databaseDocument );

            if( databaseDocument.id.value() == null ) {
                throw new Error( "documentNotCreated"  );
            }

            const result = 
                await this.deleteDocumentRecord( databaseDocument.uri() );

            log.traceOut( "("+collectionDatabase.collectionName()+")", "deleteDocument()", {result} );
            return result;

        } catch( error ) {

            log.warn( "Error deleting document", collectionDatabase.collectionName(), error );

            throw error;
        }
    }


    async archiveDocument( collectionDatabase : CollectionDatabase<DatabaseDocument>, databaseDocument : DatabaseDocument ): Promise<boolean> {
        
        log.traceIn( "("+collectionDatabase.collectionName()+")", "archiveDocument()", databaseDocument.referenceHandle().path );

        try {

            this.requireAuthorization( AuthorizationTypes.Delete, collectionDatabase );

            this.requireAuthorization( AuthorizationTypes.Delete, databaseDocument );

            if( databaseDocument.id.value() == null ) {
                throw new Error( "documentNotCreated"  );
            }

            if( !!databaseDocument.archived.value() ) {
                log.warn( "Document is already archived");
                return false;
            }

            const existingDatabaseDocumentRecord = await this.readDocumentRecord( databaseDocument.uri() ); 

            if( existingDatabaseDocumentRecord == null ) {
                throw new Error( "No document found at: " + databaseDocument.path() )
            }

            // First store audit data in document (functions will pick them up)
            databaseDocument.lastChangedAt.setValue( new Date() );

            databaseDocument.archived.setValue( true );

            databaseDocument.archivedAt.setValue( new Date() );

            let documentRecord = await databaseDocument.toRecord();

            //log.debug( "("+collectionDatabase.collectionName()+")", "documentData", documentData );

            await this.updateDocumentRecord( databaseDocument.uri(), documentRecord );

            log.traceOut( "("+collectionDatabase.collectionName()+")", "archiveDocument()" ); 
            return true;

        } catch( error ) {

            log.warn( "Error archiving document", collectionDatabase.collectionName(), error );
            
            throw error;
        }
    }


    async documentsWithProperties( 
        database : Database<DatabaseDocument>, 
        properties : Map<string,string> ) : Promise<Map<string,DatabaseDocument>> {

        log.traceIn( "documentsWithProperties()", database.path(), [...properties.keys()] );

        try {
            database.requireListAccess();

            const result = new Map<string,DatabaseDocument>();

            const databaseFilters = [] as DatabaseFilter[];

            properties.forEach( (value, property ) => {

                databaseFilters.push( {
                    property: property,
                    comparator: Comparators.Equal,
                    value: value
                });

            });
  
            const documentRecords = await this.documentRecords( database, databaseFilters );

            if( documentRecords != null ) {

                await Promise.all( Array.from( documentRecords.entries() ).map( async documentRecordEntry => { 

                    try {
                        const documentPath = documentRecordEntry[0];
                        const rawDatabaseDocument = documentRecordEntry[1];

                        const databaseDocument = 
                            await this.databaseFactory().documentFromRecord(
                                documentPath, rawDatabaseDocument) as DatabaseDocument;
    
                        if (databaseDocument == null) {    
                            throw new Error("Unable to read document from data: " + rawDatabaseDocument);
                        } 

                        if( this.authorize( AuthorizationTypes.List, databaseDocument ) ) {
                            result.set( documentPath, databaseDocument);
                        }
                        
                    } catch (error) {
                        log.warn("Error reading document snapshot", error);
                    }               
                })); 
            }

            log.traceOut( "documentsWithProperties()", result.size );
            return result;


        } catch( error ) {

            log.warn( "documentsWithProperties()", "Error querying database", database.path(), error );
            
            throw new Error( "Error querying database "+ database.path() );
        }
    }

    async expiredArchivedDocuments() : Promise<Map<string,DatabaseDocument>> {

        log.traceIn( "expiredArchivedDocuments()" );

        try {

            const result = new Map<string,DatabaseDocument>();

            const changesDatabase = 
                this.databaseFactory().collectionGroupDatabaseFromCollectionName(
                    ChangesCollection
                )!;

            const databaseFilters = [] as DatabaseFilter[];

            databaseFilters.push( {
                    property: EndDatePropertyKey,
                    comparator: Comparators.LessThan,
                    value: Date.now()
                });
            
            databaseFilters.push( {
                    property: ChangeTypePropertyKey,
                    comparator: Comparators.Equal,
                    value: ChangeTypes.Archived 
                });

            const documentRecords = await this.documentRecords( changesDatabase, databaseFilters );

            if( documentRecords != null ) {

                await Promise.all( Array.from( documentRecords.entries() ).map( async documentRecordEntry => { 

                    try {
                        const documentPath = documentRecordEntry[0];
                        const rawDatabaseDocument = documentRecordEntry[1];

                        const change = await this.databaseFactory().documentFromRecord( 
                            documentPath, rawDatabaseDocument ) as Change;
                            
                        if (change == null) {    
                            throw new Error("Unable to read change from data: " + rawDatabaseDocument);
                        } 

                        const archivedDocument = await change.changedDocument.document();

                        if( archivedDocument == null ) {
                            log.warn( "expiredArchivedDocuments()", "Could not read archived document for change: " + documentPath );
                        }
                        else if( !archivedDocument.archived.value() ) {
                            log.warn( "expiredArchivedDocuments()", "Document is no longer archived, avoid later requeries: " + documentPath);

                            change.endDate.setValue( undefined ); // Prevenst subsequent query matches
                            
                            await change.update(); 
                        }
                        else {
                            result.set( archivedDocument.referenceHandle().path, archivedDocument );
                        }
                        
                    } catch (error) {
                        log.warn("Error reading document snapshot", error);
                    }               
                })); 
                
            }

            log.traceOut( "expiredArchivedDocuments()", result.size );
            return result;


        } catch( error ) {

            log.warn( "expiredArchivedDocuments()", "Error querying archived documents", error );
            
            throw new Error( "Error querying archived documents: " + (error as any).message );
        }
    }

    async rewriteDocument( databaseDocument : DatabaseDocument, recursive? : boolean ) : Promise<void> { 

        try {
            log.traceIn("rewriteDocument()", databaseDocument.title.value() );

            await databaseDocument.update( true );

            if( !recursive ) {
                log.traceOut("rewriteDocument()", "Done non recursive" );
                return;
            }

            const collectionPropertiesSelector =
                { includePropertyTypes: [PropertyTypes.Collection] } as PropertiesSelector;

            const subcollectionProperties = databaseDocument.properties(collectionPropertiesSelector);

            for( const subcollectionProperty of subcollectionProperties.values() ) {

                const collectionDatabase =
                    (subcollectionProperty as CollectionProperty<DatabaseDocument>).collection();

                // Changes have admin security access and must be handled with admin rights from back end delete monitoring

                const collectionDocuments = await collectionDatabase.documents();

                for( const collectionDocument of collectionDocuments.values() ) {

                    await this.rewriteDocument( collectionDocument, recursive );
                }
            }

            log.traceOut("rewriteDocument()", "Done recursive" );

        } catch (error) {
            log.warn("Error rewriting document and its collections", error);
        }
    }

    databaseFactory() : DatabaseFactory {
        return this._databaseFactory!;
    }

    setDatabaseFactory( databaseFactory : DatabaseFactory ) : void {
        this._databaseFactory = databaseFactory;
    }

    async clearAll() : Promise<void> {

        log.traceIn("clearAll()" );

        try {

            this._collectionGroupMonitors.clear();

            this._collectionMonitors.clear();

            this._documentMonitors.clear();

            log.traceOut("clearAll()" );

        } catch( error ) {

            log.warn( "clearAll()", "Error clearing database manager", error );
            
            throw new Error( "Error clearing database manager: " + (error as any).message );
        }
    }

    abstract documentRecords( 
        database : Database<DatabaseDocument>, 
        databaseFilters? : DatabaseFilter[] ): Promise<Map<string,DatabaseRecord>>; 

    abstract documentReference( uri : string ) : any | undefined;

    abstract documentUri( documentReference : any ) : string | undefined;

    abstract documentRecord( documentReference : any ): Promise<[string,DatabaseRecord] | undefined>;

    abstract newDocumentRecordId( collectionDatabase : CollectionDatabase<DatabaseDocument> ): Promise<string>; 
    
    abstract createDocumentRecord( uri : string, documentRecord : DatabaseRecord  ): Promise<void>; 

    abstract readDocumentRecord( uri : string ): Promise<DatabaseRecord | undefined>; 

    abstract updateDocumentRecord( uri : string, documentRecord : DatabaseRecord  ): Promise<void>; 

    abstract deleteDocumentRecord( uri : string ): Promise<boolean>; 

    abstract database( database : Database<DatabaseDocument> ): Promise<Map<string,DatabaseDocument>>; 

    abstract monitorDatabase( database : Database<DatabaseDocument> ): Promise<void>; 

    abstract releaseDatabase( database : Database<DatabaseDocument> ): Promise<void>; 

    abstract monitorDocuments( 
        collectionDatabase : CollectionDatabase<DatabaseDocument>, documentPaths : string[] ) : Promise<void>;

    abstract releaseDocuments( 
        collectionDatabase : CollectionDatabase<DatabaseDocument>, documentPaths : string[] ) : Promise<void>;

    abstract releaseAllDocuments( 
        collectionDatabase : CollectionDatabase<DatabaseDocument> ) : Promise<void>;

    private _databaseFactory? : DatabaseFactory;

    readonly converter : DatabaseConverter;

    readonly nestedCollections : boolean;

    readonly collectionGroups : boolean;

    readonly clientEncryption : boolean;

    readonly useArchive : boolean;

    protected _collectionGroupMonitors : Map<string,any> = new Map<string,any | null>();

    protected _collectionMonitors : Map<string,any> = new Map<string,any | null>();

    protected _documentMonitors : Map<string,Map<string,any>> = new Map<string,Map<string,any | null>>();

}
