import { AbstractObservable, AllSessions, AuthorizationTypes, Monitor, NamespaceSeparator, Observable, Observation } from "@dao/common";
import { DatabaseDocument } from "../spec/databaseDocument";
import { Database } from "../spec/database";
import { Template } from "../../documents/spec/template";
import { ReferenceHandle } from "../impl/referenceHandle";
import { TemplatedDocument } from "../spec/templatedDocument";
import { databaseServiceFactory } from "../impl/databaseServiceFactory";
import { log } from "../impl/genericDatabaseService";
import { DatabaseType } from "../defs/databaseType";
import { DatabaseManager } from "../spec/databaseManager";
import { DatabaseFilter } from "../types/databaseFilter";


export abstract class AbstractDatabase<DerivedDocument extends DatabaseDocument> 
    extends AbstractObservable implements Database<DerivedDocument> {

    requireListAccess(): void {
        this.databaseManager.requireAuthorization( AuthorizationTypes.List, this );
    }

    listableDocuments( documents: Map<string, DerivedDocument> ): Map<string, DerivedDocument> {
        return new Map( Array.from( documents.entries() ).filter( ([, document]) => this.databaseManager.authorize( AuthorizationTypes.List, document ) ) );
    }

    constructor(
        databaseManager : DatabaseManager,
        databaseType : DatabaseType,
        collectionName: string,
        queryDocumentName: string | undefined,
        documentNames : string[],
        owner? : DatabaseDocument,
        template? : Template<TemplatedDocument> ) {

        super();

        this.databaseManager = databaseManager;

        this.databaseType = databaseType;

        this._collectionName = collectionName;

        this._queryDocumentName = queryDocumentName;

        this._documentNames = documentNames;

        this._owner = owner;

        this._template = template;

        //log.traceInOut( "("+this.collectionName()+")", "constructor()" );
    }


    owner() : DatabaseDocument | undefined {
        return this._owner;
    }

    collectionName() : string {
        return this._collectionName;
    }

    queryDocumentName() : string | undefined {
        return this._queryDocumentName;
    }

    documentNames() : string[] {
        return this._documentNames;
    }

    defaultDocumentName() : string {
        return this._documentNames[0]!; 
    }

    queryTemplatePath() : string | undefined {
        return this._template?.path();
    }

    queryTemplateUri() : string | undefined {
        return this._template?.uri();
    }

    async notifyMonitors( observation : Observation, databaseDocuments : Map<string,DerivedDocument> ) : Promise<void>  {
    
        for( const monitor of super.observers().values() ) { 

            this.notifyMonitor( monitor, observation, databaseDocuments );
        }
    }


    protected async notifyMonitor( monitor : Monitor, observation : Observation, databaseDocuments : Map<string,DerivedDocument> ) : Promise<void> {
    
        if( log.traceEnabled() ) {
            log.traceIn("(" + this.collectionName()+ ")", "notifyMonitor()", {monitor}, {observation}, {
                databaseDocuments: new Map( Array.from( databaseDocuments, ([key, document]) => [key, document.toString()] ) )
            } );
        }

        try {
            if( monitor.onNotify != null ) {

                let result;
                if( monitor.objectIdsFilter != null && monitor.objectIdsFilter.length > 0 ) {

                    result = new Map<string,DerivedDocument>();

                    for( const filteredObjectId of monitor.objectIdsFilter ) {

                        log.debug("(" + this.collectionName()+ ")", "notifyMonitor()", {filteredObjectId});

                        const filteredDocument = databaseDocuments.get( this.documentCacheKeyFromUri( filteredObjectId ) );

                        if( log.debugEnabled() ) {
                            log.debug("(" + this.collectionName()+ ")", "notifyMonitor()", {filteredDocument: filteredDocument?.toString()});
                        }

                        if( filteredDocument != null ) {
                            result.set( filteredObjectId, filteredDocument );
                        }
                    }
                }
                else {
                    result = new Map<string,DerivedDocument>( [...databaseDocuments] );
                }

                if( result.size === 1 ) {

                    const resultDocument = Array.from( result.values() )[0];

                    await monitor.onNotify( this, observation, resultDocument.uri(), resultDocument  );

                    if( log.debugEnabled() ) {
                        log.debug("(" + this.collectionName()+ ")", "notifyMonitor()", {resultDocument: resultDocument.toString()} );
                    }

                }
                else {
                    await monitor.onNotify( this, observation, this.uri(), result  );

                    if( log.debugEnabled() ) {
                        log.debug("(" + this.collectionName()+ ")", "notifyMonitor()", {
                            result: new Map( Array.from( result, ([key, document]) => [key, document.toString()] ) )
                        } );
                    }
                }
            } 

            log.traceOut("(" + this.collectionName()+ ")", "notifyMonitors()");

        } catch (error) {

            log.warn("Error notyfying monitors for", this.collectionName(), error);
        }
    }

    protected documentCacheKeyFromUri( uri : string ) {
        return this.databaseManager.databaseFactory().uriToPath( uri )!;
    }

    namespace() : string {
        return this.path().replaceAll( "/", NamespaceSeparator );
    }

    abstract newDocument( documentPath?: string ): DerivedDocument;

    abstract path() : string;

    abstract uri() : string;

    abstract documents( databaseFilters?: DatabaseFilter[] ): Promise<Map<string,DerivedDocument>>;

    abstract referenceHandles(): Promise<Map<string,ReferenceHandle<DerivedDocument>>>;

    abstract document( documentPath: string ): Promise<DerivedDocument | undefined>;

    readonly databaseManager : DatabaseManager;
    
    readonly databaseType : DatabaseType;
    
    private readonly _owner? : DatabaseDocument;

    private readonly _template?: Template<TemplatedDocument>;

    private readonly _collectionName : string;

    private readonly _queryDocumentName: string | undefined;

    private readonly _documentNames : string[];

}