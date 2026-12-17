import {
    AbstractDatabaseManager,
    BasicDatabaseConverter,
    CollectionDatabase,
    Comparators,
    Database,
    DatabaseDocument,
    DatabaseFilter,
    DatabaseRecord,
    EncodingTypes,
    log,
    PropertyTypes,
    XmlObject,
} from "@dao/database";
import { ConfigurationManager } from "@dao/configuration";
import sipxRestApiMap from "../../../data/config/databases/rest/sipxRestApiMap.json";

export const sipxRestDatabaseName = "sipx";

export class SipxRestDatabaseManager extends AbstractDatabaseManager {

    constructor( params: {
        configurationManager?: ConfigurationManager;
        baseUrl?: string;
        credentials?: { username: string; password: string };
    } ) {
        super( {
            clientEncryption: false,
            useArchive: false,
            nestedCollections: false,
            collectionGroups: false,
            converter: new BasicDatabaseConverter(),
        } );

        if( params.configurationManager == null && params.baseUrl == null ) {
            throw new Error( "sipX REST configuration or base URL is required" );
        }
        const baseUrl = params.baseUrl ?? "https://" +
            params.configurationManager!.config( "sipxRest", "host" ) + ":" +
            params.configurationManager!.config( "sipxRest", "port" ) +
            params.configurationManager!.config( "sipxRest", "path" );
        this._baseUrl = baseUrl.replace( /\/$/, "" );
        const restConfiguration: typeof sipxRestApiMap = params.configurationManager != null
            ? params.configurationManager.config( "rest" )
            : sipxRestApiMap;
        if( restConfiguration?.collections == null ) {
            throw new Error( "sipX REST API map is missing collections" );
        }
        for( const [collectionName, collection] of Object.entries( restConfiguration.collections ) ) {
            this._operations.set( collectionName, new Map( Object.entries( collection.operations ?? {} ) ) );
            if( "queries" in collection ) {
                this._queries.set( collectionName, new Map( Object.entries( collection.queries ) ) );
            }
            if( "itemTag" in collection ) {
                this._itemTags.set( collectionName, collection.itemTag );
            }
        }
        if( params.credentials != null ) {
            if( new URL( this._baseUrl ).protocol !== "https:" ) {
                throw new Error( "Basic authentication requires HTTPS" );
            }
            if( params.credentials.username.includes( ":" ) ) {
                throw new Error( "Basic authentication username cannot contain a colon" );
            }
            const bytes = new TextEncoder().encode( params.credentials.username + ":" + params.credentials.password );
            this._authorization = "Basic " + btoa( Array.from( bytes, byte => String.fromCharCode( byte ) ).join( "" ) );
        }
    }

    documentReference( uri: string ): string {
        return uri;
    }

    documentUri( documentReference: unknown ): string | undefined {
        return typeof documentReference === "string" ? documentReference : undefined;
    }

    async documentRecord( documentReference: unknown ): Promise<[string, DatabaseRecord] | undefined> {
        log.traceIn( "documentRecord()", documentReference );

        try {
            const uri = this.documentUri( documentReference );

            if( uri == null ) {
                log.traceOut( "documentRecord()", "invalid reference" );
                return undefined;
            }

            const record = await this.readDocumentRecord( uri );
            const result = record == null ? undefined : [uri, record] as [string, DatabaseRecord];

            log.traceOut( "documentRecord()", uri, result != null );
            return result;
        } catch( error ) {
            log.warn( "documentRecord()", "Error retrieving database record", documentReference, error );
            throw new Error( (error as Error).message );
        }
    }

    async newDocumentRecordId( collectionDatabase: CollectionDatabase<DatabaseDocument> ): Promise<string> {
        log.traceIn( "newDocumentRecordId()" );
        if( collectionDatabase.collectionName() === "users" ) {
            throw new Error( "sipX user ID is required" );
        }
        const newId = Date.now().toString();
        log.traceOut( "newDocumentRecordId()", newId );
        return newId;
    }

    async readDocumentRecord( uri: string ): Promise<DatabaseRecord | undefined> {
        log.traceIn( "readDocumentRecord()", uri );

        try {
            const documentId = this.databaseFactory().documentId( uri );

            if( documentId == null || documentId === "new" ) {
                log.traceOut( "readDocumentRecord()", uri, "invalid id or collection" );
                return undefined;
            }

            const collectionName = this.databaseFactory().collectionNameFromUri( uri );
            const operations = collectionName == null ? undefined : this._operations.get( collectionName );
            if( operations == null ) {
                throw new Error( "No sipX REST API mapping for collection: " + collectionName );
            }
            const operation = operations.get( "read" );
            if( operation == null || !operation.method || !operation.url ) {
                throw new Error( "Unsupported sipX REST operation: read" );
            }
            const url = this.operationUrl( operation.url, documentId );
            const response = await fetch( url, {
                method: operation.method,
                headers: this.headers( { "Accept": this.mediaType( operation.format ) } )
            } );

            if( response.status === 404 ) {
                log.traceOut( "readDocumentRecord()", uri, "404 not found" );
                return undefined;
            }

            if( !response.ok ) {
                throw new Error( "sipX REST read failed: " + response.status + " " + response.statusText );
            }

            const text = await response.text();
            const record = await this.parseDocumentToRecord( uri, text, operation.format );
            if( record.path !== uri.split( "?" )[0] ) {
                log.traceOut( "readDocumentRecord()", uri, "document identity does not match" );
                return undefined;
            }

            log.traceOut( "readDocumentRecord()", uri, record != null );
            return record;
        } catch( error ) {
            log.warn( "readDocumentRecord()", "Error reading sipX record", uri, error );
            throw new Error( (error as Error).message );
        }
    }

    async documentRecords(
        database: Database<DatabaseDocument>,
        databaseFilters?: DatabaseFilter[]
    ): Promise<Map<string, DatabaseRecord>> {
        log.traceIn( "documentRecords()", database.uri() );

        try {
            const collectionName = database.collectionName();
            const operations = this._operations.get( collectionName );
            if( operations == null ) {
                throw new Error( "No sipX REST API mapping for collection: " + collectionName );
            }
            const filters = databaseFilters ?? [];
            this.validateFilters( database, filters );
            const queries = this._queries.get( collectionName );
            const mappedFilter = filters.find( filter =>
                filter.comparator === Comparators.Equal && !filter.ignoreEmpty &&
                queries?.has( filter.property )
            );
            let response: Response;
            let format: string;
            if( mappedFilter != null ) {
                const query = queries!.get( mappedFilter.property )!;
                const path = query.url;
                const placeholder = "{query}";
                if( typeof path !== "string" || !path.startsWith( "/" ) ||
                    !path.includes( placeholder ) || typeof mappedFilter.value !== "string" ||
                    mappedFilter.value.length === 0 || mappedFilter.value === "." || mappedFilter.value === ".." ) {
                    throw new Error( "Invalid sipX REST query mapping or value for: " + mappedFilter.property );
                }
                const queryPath = path.split( placeholder ).join( encodeURIComponent( mappedFilter.value ) );
                if( /[{}]/.test( queryPath ) ) {
                    throw new Error( "Invalid sipX REST query path: " + path );
                }
                format = query.format;
                response = await fetch( this._baseUrl + queryPath, {
                    method: "GET",
                    headers: this.headers( { "Accept": this.mediaType( format ) } )
                } );
                if( response.status === 404 ) {
                    return new Map();
                }
                if( !response.ok ) {
                    throw new Error( "sipX REST query failed: " + response.status + " " + response.statusText );
                }
            } else {
                const operation = operations.get( "list" );
                if( operation == null || !operation.method || !operation.url ) {
                    throw new Error( "Unsupported sipX REST operation: list" );
                }
                format = operation.format;
                response = await fetch( this.operationUrl( operation.url ), {
                    method: operation.method,
                    headers: this.headers( { "Accept": this.mediaType( format ) } )
                } );
                if( !response.ok ) {
                    throw new Error( "sipX REST list records failed: " + response.status + " " + response.statusText );
                }
            }

            const text = await response.text();
            const records = await this.parseRecords( database, text, format );
            const result = await this.filterRecords( records, filters );

            log.traceOut( "documentRecords()", database.uri(), result.size );
            return result;
        } catch( error ) {
            log.warn( "documentRecords()", "Error querying sipX records", database.uri(), error );
            throw new Error( (error as Error).message );
        }
    }

    private async parseRecords(
        database: Database<DatabaseDocument>, responseText: string,
        format: string
    ): Promise<Map<string, DatabaseRecord>> {
        if( format === EncodingTypes.Xml ) {
            return this.parseXmlsToRecordMap( database, responseText );
        }
        if( format !== EncodingTypes.Json ) {
            throw new Error( "Unsupported sipX REST document format: " + format );
        }
        let value: unknown;
        try {
            value = JSON.parse( responseText );
        } catch {
            throw new Error( "Invalid sipX REST JSON response" );
        }
        const collectionName = database.collectionName();
        const collectionValue: unknown = value != null && typeof value === "object" &&
            collectionName in value ? (value as Record<string, unknown>)[collectionName] : undefined;
        const values: unknown[] = Array.isArray( value ) ? value :
            Array.isArray( collectionValue ) ? collectionValue : [value];
        const records = new Map<string, DatabaseRecord>();
        for( const item of values ) {
            if( item == null || typeof item !== "object" || Array.isArray( item ) ) {
                throw new Error( "Invalid sipX REST document" );
            }
            const record = await this.parseDocumentToRecord(
                database.path() + "/new", JSON.stringify( item ), format
            );
            if( typeof record.path !== "string" || record.path.endsWith( "/new" ) ) {
                throw new Error( "sipX REST document is missing an ID" );
            }
            records.set( record.path, record );
        }
        return records;
    }

    private validateFilters( database: Database<DatabaseDocument>, filters: DatabaseFilter[] ): void {
        if( filters.length === 0 ) {
            return;
        }
        const document = this.databaseFactory().newDocumentFromUri( database.path() + "/new" );
        if( document == null ) {
            throw new Error( "Cannot construct document for collection: " + database.collectionName() );
        }
        const supportedComparators: string[] = [
            Comparators.Equal, Comparators.NotEqual, Comparators.LessThan, Comparators.LessThanOrEqual,
            Comparators.GreaterThan, Comparators.GreaterThanOrEqual, Comparators.Includes,
            Comparators.IncludesAny, Comparators.NotIncludes, Comparators.Exists, Comparators.NotExists
        ];
        for( const filter of filters ) {
            const property = document.property( filter.property );
            if( property == null || property.type === PropertyTypes.Collection ) {
                throw new Error( "Unsupported sipX REST filter property: " + filter.property );
            }
            if( !supportedComparators.includes( filter.comparator ) ) {
                throw new Error( "Unsupported sipX REST filter comparator: " + filter.comparator );
            }
        }
    }

    private async filterRecords(
        records: Map<string, DatabaseRecord>, filters: DatabaseFilter[]
    ): Promise<Map<string, DatabaseRecord>> {
        if( filters.length === 0 ) {
            return records;
        }
        const result = new Map<string, DatabaseRecord>();
        for( const [uri, record] of records ) {
            const document = this.databaseFactory().newDocumentFromUri( uri );
            if( document == null ) {
                throw new Error( "Cannot construct document for URI: " + uri );
            }
            document.fromRecord( { ...record } );
            let matches = true;
            for( const filter of filters ) {
                const property = document.property( filter.property );
                if( property == null ) {
                    throw new Error( "Unknown sipX REST filter property: " + filter.property );
                }
                if( filter.comparator === Comparators.Equal && !filter.ignoreEmpty ) {
                    matches = property.value() === filter.value;
                } else if( filter.comparator === Comparators.LessThanOrEqual ) {
                    const value = property.value();
                    matches = !!filter.ignoreEmpty && (value == null || value.length === 0 || value.size === 0) ||
                        property.compareValue( filter.value ) <= 0;
                } else {
                    matches = document.matchFilter( { databaseFilters: new Map( [[filter.property, filter]] ) } );
                }
                if( !matches ) {
                    break;
                }
            }
            if( matches ) {
                result.set( uri, record );
            }
        }
        return result;
    }

    async createDocumentRecord( uri: string, documentRecord: DatabaseRecord ): Promise<void> {
        log.traceIn( "createDocumentRecord()", uri );

        try {
            const collectionName = this.databaseFactory().collectionNameFromUri( uri );
            const operations = collectionName == null ? undefined : this._operations.get( collectionName );
            if( operations == null ) {
                throw new Error( "No sipX REST API mapping for collection: " + collectionName );
            }
            const operation = operations.get( "create" );
            if( operation == null || !operation.method || !operation.url ) {
                throw new Error( "Unsupported sipX REST operation: create" );
            }
            const body = await this.recordToDocument( uri, documentRecord, operation.format );
            const url = this.operationUrl( operation.url, this.databaseFactory().documentId( uri ) );

            const response = await fetch( url, {
                method: operation.method,
                headers: this.headers( { "Content-Type": this.mediaType( operation.format ) } ),
                body
            } );

            if( !response.ok ) {
                throw new Error( "sipX REST create record failed: " + response.status + " " + response.statusText );
            }

            log.traceOut( "createDocumentRecord()", uri );
        } catch( error ) {
            log.warn( "createDocumentRecord()", "Error creating sipX record", uri, error );
            throw new Error( (error as Error).message );
        }
    }

    async updateDocumentRecord( uri: string, documentRecord: DatabaseRecord ): Promise<void> {
        log.traceIn( "updateDocumentRecord()", uri );

        try {
            const documentId = this.databaseFactory().documentId( uri );
            const collectionName = this.databaseFactory().collectionNameFromUri( uri );
            const operations = collectionName == null ? undefined : this._operations.get( collectionName );
            if( operations == null ) {
                throw new Error( "No sipX REST API mapping for collection: " + collectionName );
            }
            const operation = operations.get( "update" );
            if( operation == null || !operation.method || !operation.url ) {
                throw new Error( "Unsupported sipX REST operation: update" );
            }
            const body = await this.recordToDocument( uri, documentRecord, operation.format );

            const url = this.operationUrl( operation.url, documentId );

            const response = await fetch( url, {
                method: operation.method,
                headers: this.headers( { "Content-Type": this.mediaType( operation.format ) } ),
                body
            } );

            if( !response.ok ) {
                throw new Error( "sipX REST update record failed: " + response.status + " " + response.statusText );
            }

            log.traceOut( "updateDocumentRecord()", uri );
        } catch( error ) {
            log.warn( "updateDocumentRecord()", "Error updating sipX record", uri, error );
            throw new Error( (error as Error).message );
        }
    }

    async deleteDocumentRecord( uri: string ): Promise<boolean> {
        log.traceIn( "deleteDocumentRecord()", uri );

        try {
            const documentId = this.databaseFactory().documentId( uri );
            const collectionName = this.databaseFactory().collectionNameFromUri( uri );
            const operations = collectionName == null ? undefined : this._operations.get( collectionName );
            if( operations == null ) {
                throw new Error( "No sipX REST API mapping for collection: " + collectionName );
            }
            const operation = operations.get( "delete" );
            if( operation == null || !operation.method || !operation.url ) {
                throw new Error( "Unsupported sipX REST operation: delete" );
            }
            const url = this.operationUrl( operation.url, documentId );
            const response = await fetch( url, { method: operation.method, headers: this.headers() } );

            if( !response.ok && response.status !== 404 ) {
                throw new Error( "sipX REST delete record failed: " + response.status + " " + response.statusText );
            }
            const deleted = response.ok;
            log.traceOut( "deleteDocumentRecord()", uri, deleted );
            return deleted;
        } catch( error ) {
            log.warn( "deleteDocumentRecord()", "Error deleting sipX record", uri, error );
            throw new Error( (error as Error).message );
        }
    }

    async database(
        database: Database<DatabaseDocument>
    ): Promise<Map<string, DatabaseDocument>> {
        log.traceIn( "database()", database.uri() );

        try {
            const records = await this.documentRecords( database );
            const result = new Map<string, DatabaseDocument>();

            for( const [uri, record] of records ) {
                const doc = await this.databaseFactory().documentFromRecord( uri, record );

                if( doc != null ) {
                    result.set( uri, doc );
                }
            }

            log.traceOut( "database()", database.uri(), result.size );
            return result;
        } catch( error ) {
            log.warn( "database()", "Error hydrating sipX database records", database.uri(), error );
            throw new Error( (error as Error).message );
        }
    }

    async monitorDatabase( _database: Database<DatabaseDocument> ): Promise<void> {
        throw new Error( "Sipx REST database monitoring is not implemented" );
    }

    async releaseDatabase( _database: Database<DatabaseDocument> ): Promise<void> {
        throw new Error( "Sipx REST database monitoring is not implemented" );
    }

    async monitorDocuments(
        _collectionDatabase: CollectionDatabase<DatabaseDocument>,
        _uris: string[]
    ): Promise<void> {
        throw new Error( "Sipx REST database monitoring is not implemented" );
    }

    async releaseDocuments(
        _collectionDatabase: CollectionDatabase<DatabaseDocument>,
        _uris: string[]
    ): Promise<void> {
        throw new Error( "Sipx REST database monitoring is not implemented" );
    }

    async releaseAllDocuments(
        _collectionDatabase: CollectionDatabase<DatabaseDocument>
    ): Promise<void> {
        throw new Error( "Sipx REST database monitoring is not implemented" );
    }

    async clearAll() : Promise<void> {

        log.traceIn("clearAll()" );

        try {
            await super.clearAll();

            log.traceOut("clearAll()" );

        } catch( error ) {

            log.warn( "clearAll()", "Error clearing database manager", error );
            
            throw new Error( "Error clearing database manager: " + (error as any).message );
        }
    }

    private async parseDocumentToRecord(
        uri: string, responseText: string, format: string
    ): Promise<DatabaseRecord> {
        log.traceIn( "parseDocumentToRecord()", uri, format );

        try {
            let record: DatabaseRecord;
            if( format === EncodingTypes.Xml ) {
                record = await this.parseXmlToRecord( uri, responseText );
            } else if( format === EncodingTypes.Json ) {
                const document = this.databaseFactory().newDocumentFromUri( uri );
                if( document == null || !("fromJson" in document) || typeof document.fromJson !== "function" ) {
                    throw new Error( "Document does not support JSON for URI: " + uri );
                }
                document.fromJson( responseText );
                record = await document.toRecord( true );
            } else {
                throw new Error( "Unsupported sipX REST document format: " + format );
            }

            log.traceOut( "parseDocumentToRecord()", uri );
            return record;
        } catch( error ) {
            log.warn( "parseDocumentToRecord()", "Error parsing document to record", uri, error );
            throw new Error( (error as Error).message );
        }
    }

    private async parseXmlToRecord( uri: string, responseText: string ): Promise<DatabaseRecord> {
        log.traceIn( "parseXmlToRecord()", uri );

        try {
            const xmlDocument = this.xmlDocument( uri );
            xmlDocument.fromXml( responseText );

            const record = await xmlDocument.toRecord();

            log.traceOut( "parseXmlToRecord()", uri );
            return record;
        } catch( error ) {
            log.warn( "parseXmlToRecord()", "Error parsing XML to record", uri, error );
            throw new Error( (error as Error).message );
        }
    }

    private async parseXmlsToRecordMap( database: Database<DatabaseDocument>, responseText: string ): Promise<Map<string, DatabaseRecord>> {
        log.traceIn( "parseXmlsToRecordMap()", database.uri() );

        try {
            const result = new Map<string, DatabaseRecord>();
            const itemTag = this._itemTags.get( database.collectionName() );
            if( itemTag == null || !/^[A-Za-z_][A-Za-z0-9_.-]*$/.test( itemTag ) ) {
                throw new Error( "Missing or invalid sipX REST XML item tag" );
            }

            const itemRegex = new RegExp( "<(/?)" + itemTag + "(?:\\s[^<>]*?)?\\s*(/?)>", "g" );
            const openItems: { start: number; hasChild: boolean }[] = [];
            const itemBlocks: string[] = [];
            for( const match of responseText.matchAll( itemRegex ) ) {
                if( match[1] === "/" ) {
                    const item = openItems.pop();
                    if( item == null ) {
                        throw new Error( "Invalid sipX REST XML list" );
                    }
                    if( !item.hasChild ) {
                        itemBlocks.push( responseText.slice( item.start, match.index + match[0].length ) );
                    }
                } else if( match[2] !== "/" ) {
                    if( openItems.length > 0 ) {
                        openItems[openItems.length - 1].hasChild = true;
                    }
                    openItems.push( { start: match.index, hasChild: false } );
                }
            }
            if( openItems.length > 0 ) {
                throw new Error( "Invalid sipX REST XML list" );
            }
            for( const itemXml of itemBlocks ) {
                const collectionName = database.collectionName();
                if( itemBlocks.length === 1 && /^[A-Za-z_][A-Za-z0-9_.-]*$/.test( collectionName ) &&
                    !/<id(?:\s|>)/.test( itemXml ) &&
                    new RegExp( "<(?:m__)?" + collectionName + "(?:\\s|/|>)" ).test( itemXml ) ) {
                    continue;
                }
                const record = await this.parseXmlToRecord( database.path() + "/new", itemXml );

                if( typeof record.path !== "string" || record.path.endsWith( "/new" ) ) {
                    throw new Error( "sipX REST list record is missing an ID" );
                }
                result.set( record.path, record );
            }

            log.traceOut( "parseXmlsToRecordMap()", database.uri(), result.size );
            return result;
        } catch( error ) {
            log.warn( "parseXmlsToRecordMap()", "Error parsing sipX XML list", database.uri(), error );
            throw new Error( (error as Error).message );
        }
    }

    private recordToXml( uri: string, record: DatabaseRecord ): string {
        log.traceIn( "recordToXml()", uri );

        try {
            const xmlDocument = this.xmlDocument( uri );
            xmlDocument.fromRecord( record );

            const xml = xmlDocument.toXml();

            log.traceOut( "recordToXml()", uri );
            return xml;
        } catch( error ) {
            log.warn( "recordToXml()", "Error converting record to XML", uri, error );
            throw new Error( (error as Error).message );
        }
    }

    private xmlDocument( uri: string ): DatabaseDocument & XmlObject {
        const document = this.databaseFactory().newDocumentFromUri( uri );
        if( document == null || !this.isXmlObject( document ) ) {
            throw new Error( "Document does not implement XmlObject for URI: " + uri );
        }
        return document;
    }

    private isXmlObject( document: DatabaseDocument ): document is DatabaseDocument & XmlObject {
        return "fromXml" in document && typeof document.fromXml === "function" &&
            "toXml" in document && typeof document.toXml === "function";
    }

    private operationUrl( url: string, documentId?: string ): string {
        let path = url;
        if( path.includes( "{id}" ) || path.includes( "{key}" ) ) {
            if( documentId == null || documentId.length === 0 || documentId === "." || documentId === ".." ) {
                throw new Error( "Missing or invalid sipX REST document ID" );
            }
            path = path.replace( /\{(?:id|key)\}/g, encodeURIComponent( documentId ) );
        }
        if( !path.startsWith( "/" ) || /[{}]/.test( path ) ) {
            throw new Error( "Invalid sipX REST operation URL: " + url );
        }
        return this._baseUrl + path;
    }

    private mediaType( format: string ): string {
        switch( format ) {
            case EncodingTypes.Xml: return "application/xml";
            case EncodingTypes.Json: return "application/json";
            default: throw new Error( "Unsupported sipX REST document format: " + format );
        }
    }

    private async recordToDocument( uri: string, record: DatabaseRecord, format: string ): Promise<string> {
        if( format === EncodingTypes.Xml ) {
            return this.recordToXml( uri, { ...record } );
        }
        if( format !== EncodingTypes.Json ) {
            throw new Error( "Unsupported sipX REST document format: " + format );
        }
        const document = this.databaseFactory().newDocumentFromUri( uri );
        if( document == null || !("toJson" in document) || typeof document.toJson !== "function" ) {
            throw new Error( "Document does not support JSON for URI: " + uri );
        }
        document.fromRecord( { ...record } );
        const serialized: unknown = await document.toJson();
        if( typeof serialized !== "string" ) {
            throw new Error( "Document returned invalid JSON for URI: " + uri );
        }
        return serialized;
    }

    private headers( headers: Record<string, string> = {} ): Record<string, string> {
        return this._authorization == null ? headers : { ...headers, Authorization: this._authorization };
    }

    private readonly _baseUrl: string;
    private readonly _operations = new Map<string, Map<string, typeof sipxRestApiMap.collections.users.operations.read>>();
    private readonly _queries = new Map<string, Map<string, typeof sipxRestApiMap.collections.users.queries.id>>();
    private readonly _itemTags = new Map<string, string>();
    private readonly _authorization?: string;
}
