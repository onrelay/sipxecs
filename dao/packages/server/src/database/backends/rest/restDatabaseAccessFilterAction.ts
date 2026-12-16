import { authorizationServiceFactory, AuthorizationTypes, NamespaceSeparator } from "@dao/authorization";
import { DatabaseRecord, HttpOperations } from "@dao/database";
import type { RestRequestContext } from "../../../rest/restServer";
import { AbstractRestDatabaseFilterAction } from "./abstractRestDatabaseFilterAction";

export class RestDatabaseAccessFilterAction extends AbstractRestDatabaseFilterAction {

    constructor( context: RestRequestContext ) {
        super( "restDatabaseAccessFilter", context );
    }

    protected async passes(): Promise<boolean> {
        const { sessionId, request } = this.context;
        const factory = this.databaseFactory();
        const authorizationService = sessionId == null ? undefined : authorizationServiceFactory.get( sessionId );
        if( factory == null || authorizationService == null || request.url == null ) {
            return false;
        }

        const path = factory.uriToPath( request.url );
        if( path == null || !this.validPath( path ) ) {
            return false;
        }
        const namespace = path.replaceAll( "/", NamespaceSeparator );
        const isDocument = factory.isUriDocument( request.url );
        const collectionPath = isDocument ? path.slice( 0, path.lastIndexOf( "/" ) ) : path;
        const collectionNamespace = collectionPath.replaceAll( "/", NamespaceSeparator );
        if( request.method === HttpOperations.Get && isDocument && factory.documentId( request.url ) === "new" ) {
            return authorizationService.isAuthorized( AuthorizationTypes.Create, collectionNamespace );
        }
        if( (request.method === HttpOperations.Get || request.method === HttpOperations.Post) && !isDocument ) {
            return authorizationService.isAuthorized( AuthorizationTypes.List, namespace ) &&
                authorizationService.isAuthorized( AuthorizationTypes.Read, namespace );
        }
        if( !isDocument || factory.documentId( request.url ) === "new" ) {
            return false;
        }
        if( request.method === HttpOperations.Get ) {
            return authorizationService.isAuthorized( AuthorizationTypes.Read, namespace );
        }
        if( request.method === HttpOperations.Put ) {
            return authorizationService.isAuthorized( AuthorizationTypes.Create, collectionNamespace ) &&
                authorizationService.isAuthorized( AuthorizationTypes.Create, namespace );
        }
        if( request.method === HttpOperations.Post ) {
            return authorizationService.isAuthorized( AuthorizationTypes.Update, namespace );
        }
        if( request.method === HttpOperations.Delete ) {
            return authorizationService.isAuthorized( AuthorizationTypes.Delete, collectionNamespace ) &&
                authorizationService.isAuthorized( AuthorizationTypes.Delete, namespace );
        }
        return false;
    }

    filterRecords( records: Map<string, DatabaseRecord> ): Map<string, DatabaseRecord> {
        const { sessionId, request } = this.context;
        const factory = this.databaseFactory();
        const authorizationService = sessionId == null ? undefined : authorizationServiceFactory.get( sessionId );
        if( factory == null || authorizationService == null || request.url == null ) {
            throw new Error( "Authentication session is not active" );
        }
        const collectionPath = factory.uriToPath( request.url );
        if( collectionPath == null ) {
            throw new Error( "Invalid database URI" );
        }
        const result = new Map<string, DatabaseRecord>();
        for( const [uri, record] of records ) {
            const path = factory.uriToPath( uri );
            if( path == null || !this.validPath( path ) || !factory.isUriDocument( path ) || record.path !== path ||
                !path.startsWith( factory.databasePrefix() + "/" ) ||
                factory.collectionNameFromUri( path ) !== factory.collectionNameFromUri( collectionPath ) ) {
                throw new Error( "Invalid database record path" );
            }
            const collectionParent = collectionPath.slice( 0, collectionPath.lastIndexOf( "/" ) );
            if( collectionPath.endsWith( "-group" ) ?
                !path.startsWith( collectionParent + "/" ) :
                path.slice( 0, path.lastIndexOf( "/" ) ) !== collectionPath ) {
                throw new Error( "Database record is outside the requested collection" );
            }
            const namespace = path.replaceAll( "/", NamespaceSeparator );
            if( authorizationService.isAuthorized( AuthorizationTypes.List, namespace ) &&
                authorizationService.isAuthorized( AuthorizationTypes.Read, namespace ) ) {
                result.set( uri, record );
            }
        }
        return result;
    }

    private validPath( path: string ): boolean {
        return path.startsWith( "/" ) &&
            !/[%\\:#]/.test( path ) &&
            path.split( "/" ).slice( 1 ).every( element => element.length > 0 && element !== "." && element !== ".." );
    }
}
