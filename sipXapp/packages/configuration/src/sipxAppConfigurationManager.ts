import { ApplicationConfigurationName, LoggingConfigurationName, Target } from "@dao/common";
import { AuthenticationConfigurationName } from "@dao/authentication";
import { log } from "@dao/common";
import { SipxConfigurationManager } from "@sipxdao";

import applicationConfiguration from "./data/config/application.json";
import authenticationConfiguration from "./data/config/authentication.json";
import loggingConfiguration from "./data/config/logging.json";

export class SipxAppConfigurationManager extends SipxConfigurationManager {

    constructor( target: Target ) {

        super( target ); 

        try {
            super.load( ApplicationConfigurationName, applicationConfiguration );
            super.load( AuthenticationConfigurationName, authenticationConfiguration );
            super.load( LoggingConfigurationName, loggingConfiguration );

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