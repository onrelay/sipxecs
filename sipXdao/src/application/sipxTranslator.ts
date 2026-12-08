import { Language, Languages } from "@dao/common";
import { ConfigurationTranslator } from "@dao/configuration";

export class SipxTranslator extends ConfigurationTranslator {

    constructor( defaultLanguage: Language = Languages.English ) {
        super( defaultLanguage );

        try {

        } catch( error ) {

            //log.warn( "Error loading config cache", error );
            
            throw new Error( "Error constructing config" ); 
        }
    }
}