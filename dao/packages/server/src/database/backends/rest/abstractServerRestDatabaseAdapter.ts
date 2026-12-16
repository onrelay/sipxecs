import { IncomingMessage, ServerResponse } from "node:http";
import {
    AuthenticatedEntity,
    AuthenticationSessionId
} from "@dao/authentication";
import { DatabaseFilter, DatabasePlatform, DatabasePlatforms, DatabaseRecord, databaseServiceFactory, HttpOperations, log } from "@dao/database";
import { AbstractServerRestAdapter } from "../../../rest/abstractServerRestAdapter";
import { RestRequestContext } from "../../../rest/restServer";
import { ReadDocumentRecordAction } from "./readDocumentRecordAction";
import { DocumentRecordsAction } from "./documentRecordsAction";
import { CreateDocumentRecordAction } from "./createDocumentRecordAction";
import { UpdateDocumentRecordAction } from "./updateDocumentRecordAction";
import { DeleteDocumentRecordAction } from "./deleteDocumentRecordAction";
import { RestDatabaseAuthenticationFilterAction } from "./restDatabaseAuthenticationFilterAction";
import { RestDatabaseSessionFilterAction } from "./restDatabaseSessionFilterAction";
import { RestDatabasePlatformFilterAction } from "./restDatabasePlatformFilterAction";
import { RestDatabaseNameFilterAction } from "./restDatabaseNameFilterAction";
import { RestDatabaseUriFilterAction } from "./restDatabaseUriFilterAction";
import { RestDatabaseAccessFilterAction } from "./restDatabaseAccessFilterAction";

export class AbstractServerRestDatabaseAdapter extends AbstractServerRestAdapter {

    constructor(
        serverSessionIdForClient: ( clientSessionId: string ) => AuthenticationSessionId | undefined,
        authenticatedEntity: (
            sessionId: AuthenticationSessionId
        ) => Promise<AuthenticatedEntity | undefined>
    ) {
        super();
        this.serverSessionIdForClient = serverSessionIdForClient;
        this.authenticatedEntity = authenticatedEntity;
    }

    async handleRequest( requestContext: RestRequestContext ): Promise<void> {
        const { request, response } = requestContext;
        const uri = request.url;

        if( uri == null ) {
            response.statusCode = 400;
            response.end( "Missing database URI" );
            return;
        }

        log.traceIn( "handleRequest()", request.method, uri );

        try {
            const accessFilter = new RestDatabaseAccessFilterAction( requestContext );
            const filters = [
                new RestDatabaseSessionFilterAction( requestContext, this.serverSessionIdForClient ),
                new RestDatabaseAuthenticationFilterAction( requestContext, this.authenticatedEntity ),
                new RestDatabasePlatformFilterAction( requestContext ),
                new RestDatabaseNameFilterAction( requestContext ),
                new RestDatabaseUriFilterAction( requestContext ),
                accessFilter
            ];
            for( const filter of filters ) {
                if( !await filter.execute() ) {
                    response.statusCode = 403;
                    response.end();
                    return;
                }
            }

            if( requestContext.sessionId == null ) {
                response.statusCode = 403;
                response.end();
                return;
            }
            const { databasePlatform, databaseName, isDocument } = this.databaseRequest( uri );
            let result: DatabaseRecord | DatabaseRecord[] | Map<string, DatabaseRecord> | boolean | undefined;

            if( request.method === HttpOperations.Get ) {
                if( isDocument ) {
                    const action = new ReadDocumentRecordAction( {
                        sessionId: requestContext.sessionId,
                        databasePlatform,
                        databaseName,
                        uri
                    } );
                    result = await action.execute();
                } else {
                    const action = new DocumentRecordsAction( {
                        sessionId: requestContext.sessionId,
                        databasePlatform,
                        databaseName,
                        uri
                    } );
                    result = await action.execute();
                }
            }
            else if( request.method === HttpOperations.Put && isDocument ) {
                const requestBody = await this.readRequestBody( request );
                const action = new CreateDocumentRecordAction( {
                    sessionId: requestContext.sessionId,
                    databasePlatform,
                    databaseName,
                    uri,
                    documentRecord: requestBody as DatabaseRecord
                } );
                result = await action.execute();
            }
            else if( request.method === HttpOperations.Post ) {
                const requestBody = await this.readRequestBody( request );

                if( isDocument ) {
                    const action = new UpdateDocumentRecordAction( {
                        sessionId: requestContext.sessionId,
                        databasePlatform,
                        databaseName,
                        uri,
                        documentRecord: requestBody as DatabaseRecord
                    } );
                    result = await action.execute();
                } else {
                    const action = new DocumentRecordsAction( {
                        sessionId: requestContext.sessionId,
                        databasePlatform,
                        databaseName,
                        uri,
                        databaseFilters: requestBody as DatabaseFilter[]
                    } );
                    result = await action.execute();
                }
            }
            else if( request.method === HttpOperations.Delete ) {
                const action = new DeleteDocumentRecordAction( {
                    sessionId: requestContext.sessionId,
                    databasePlatform,
                    databaseName,
                    uri
                } );
                result = await action.execute();
            }
            else {
                response.statusCode = 501;
                response.end( "REST method is not implemented" );
                return;
            }

            if( result instanceof Map ) {
                result = accessFilter.filterRecords( result );
            }

            if( result == null || result === false ) {
                response.statusCode = 404;
                response.end();
                return;
            }

            response.statusCode = 200;
            response.setHeader( "Content-Type", "application/json" );

            if( result instanceof Map ) {
                response.end( JSON.stringify( Object.fromEntries( result ) ) );
            }
            else {
                response.end( JSON.stringify( result ) );
            }

            log.traceOut( "handleRequest()", request.method, uri );
        } catch( error ) {
            log.warn( "handleRequest()", "Error handling REST request", request.method, uri, error );
            response.statusCode = requestContext.sessionId != null &&
                databaseServiceFactory.get( requestContext.sessionId ) == null ? 403 : 500;
            response.end( (error as Error).message );
        }
    }

    private readRequestBody( request: IncomingMessage ): Promise<DatabaseRecord | DatabaseFilter[]> {
        return new Promise( (resolve, reject) => {
            let body = "";

            request.setEncoding( "utf8" );
            request.on( "data", chunk => body += chunk );
            request.on( "end", () => {
                try {
                    resolve( body.length === 0 ? {} : JSON.parse( body ) );
                } catch( error ) {
                    reject( new Error( "Invalid JSON request body" ) );
                }
            } );
            request.on( "error", reject );
        } );
    }

    private databaseRequest( uri: string ): {
        databasePlatform: DatabasePlatform;
        databaseName: string;
        isDocument: boolean;
    } {
        const pathElements = new URL( uri, "http://localhost" ).pathname
            .split( "/" )
            .filter( pathElement => pathElement.length > 0 );
        const databasePlatform = pathElements[0];
        const databaseName = pathElements[1];
        if( databasePlatform == null ||
            !Object.values( DatabasePlatforms ).includes( databasePlatform as DatabasePlatform ) ||
            databaseName == null ||
            databaseName.length === 0 ) {
            throw new Error( "Invalid database URI: " + uri );
        }

        const databasePathElements = pathElements.slice( 2 );
        return {
            databasePlatform: databasePlatform as DatabasePlatform,
            databaseName,
            isDocument: databasePathElements.length > 0 && databasePathElements.length % 2 === 0
        };
    }

    private readonly serverSessionIdForClient: (
        clientSessionId: string
    ) => AuthenticationSessionId | undefined;
    private readonly authenticatedEntity: (
        sessionId: AuthenticationSessionId
    ) => Promise<AuthenticatedEntity | undefined>;
}
