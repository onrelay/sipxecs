import { Environment, LoggingConfigurationName, Platform, Target, Targets } from "@dao/common";
import { AbstractConfigurationManager } from "@dao/configuration";
import { log, DatabasesConfigurationName } from "@dao/database";
import { SecurityConfigurationName } from "@dao/security";

import databasesConfiguration from "../data/config/databases/databases.json";
import securityConfiguration from "../data/config/security.json";
import restConfiguration from "../data/config/databases/rest/sipxRestApiMap.json";
import authorizationsConfiguration from "../data/config/authorizations.json";
import authenticationLookupConfiguration from "../data/config/authenticationLookup.json";

export class SipxConfigurationManager extends AbstractConfigurationManager {

    constructor( target: Target ) {

        super( target ); 

        try {
            super.load( SecurityConfigurationName, securityConfiguration );
            super.load( "authorizations", authorizationsConfiguration );
            super.load( "authenticationLookup", authenticationLookupConfiguration );

            super.load( DatabasesConfigurationName, databasesConfiguration );
            const collections = Object.fromEntries(
                Object.entries( databasesConfiguration.collections ).map( ([name, collection]) => [
                    name, { ...collection, documentNames: collection.documents }
                ] )
            );
            super.load( "collections", collections );
            super.load( "rest.sipx", { collections } );
            super.load( "rest", restConfiguration );

        } catch( error ) {

            //log.warn( "Error loading config cache", error );
            
            throw new Error( "Error constructing config" ); 
        }
    }

    async loadDocuments() : Promise<boolean> {
        log.traceIn( "loadDocuments()" ); 

        try {

            log.traceOut("loadDocuments()" );
            return true;
            
        } catch( error ) {

            log.warn( "Error loading documents", error );
            
            throw new Error( "Error loading documents" );
        }
    }
}