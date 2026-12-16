import { AbstractObservable, AllSessions, Monitor, Observable, Observation } from "@dao/common";
import { DatabaseDocument } from "../spec/databaseDocument";
import { Database } from "../spec/database";
import { Template } from "../../documents/spec/template";
import { DatabaseAccess, DatabasePermissionDeniedError } from "../impl/databaseAccess";
import { ReferenceHandle } from "../impl/referenceHandle";
import { TemplatedDocument } from "../spec/templatedDocument";
import { databaseServiceFactory } from "../impl/databaseServiceFactory";
import { log } from "../impl/genericDatabaseService";
import { DatabaseType } from "../defs/databaseType";
import { authorizationServiceFactory, AuthorizationTypes, NamespaceSeparator } from "@dao/authorization";
import { DatabaseManager } from "../spec/databaseManager";


export abstract class AbstractDatabase<DerivedDocument extends DatabaseDocument> 
    extends AbstractObservable implements Database<DerivedDocument> {

    requireListAccess(): void {
        if( !this.databaseAccess().allowList ) {
            throw new Error( DatabasePermissionDeniedError );
        }
    }

    listableDocuments( documents: Map<string, DerivedDocument> ): Map<string, DerivedDocument> {
        return new Map( Array.from( documents.entries() ).filter( ([, document]) => document.databaseAccess().allowList ) );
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
    
        log.traceIn("(" + this.collectionName()+ ")", "notifyMonitor()", {monitor}, {observation}, {databaseDocuments} );

        try {
            if( monitor.onNotify != null ) {

                let result;
                if( monitor.objectIdsFilter != null && monitor.objectIdsFilter.length > 0 ) {

                    result = new Map<string,DerivedDocument>();

                    for( const filteredObjectId of monitor.objectIdsFilter ) {

                        log.debug("(" + this.collectionName()+ ")", "notifyMonitor()", {filteredObjectId});

                        const filteredDocument = databaseDocuments.get( this.documentCacheKeyFromUri( filteredObjectId ) );

                        log.debug("(" + this.collectionName()+ ")", "notifyMonitor()", {filteredDocument});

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

                    log.debug("(" + this.collectionName()+ ")", "notifyMonitor()", {resultDocument} );

                }
                else {
                    await monitor.onNotify( this, observation, this.uri(), result  );

                    log.debug("(" + this.collectionName()+ ")", "notifyMonitor()", {result} );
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

    databaseAccess() : DatabaseAccess {
        const path = this.path()!;
        const accessOverride = this.databaseManager.databaseAccessForPath( path );
        if( accessOverride != null ) {
            return accessOverride;
        }

        const namespace = path.replaceAll( "/", NamespaceSeparator );
        const authorizationService = authorizationServiceFactory.get()!;
        
        const databaseAccess = new DatabaseAccess(
            authorizationService.isAuthorized( AuthorizationTypes.List, namespace ),
            authorizationService.isAuthorized( AuthorizationTypes.Create, namespace ),
            authorizationService.isAuthorized( AuthorizationTypes.Read, namespace ),
            authorizationService.isAuthorized( AuthorizationTypes.Update, namespace ),
            authorizationService.isAuthorized( AuthorizationTypes.Delete, namespace )
            );
            
        //log.traceInOut( "databaseAccess()", {databaseAccess} )
        return databaseAccess;
    }

    abstract newDocument( documentPath?: string ): DerivedDocument;

    abstract path() : string;

    abstract uri() : string;

    abstract documents(): Promise<Map<string,DerivedDocument>>;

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