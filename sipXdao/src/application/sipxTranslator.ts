import { Language, Languages } from "@dao/common";
import { ConfigurationTranslator } from "@dao/configuration";
import sipxEnTranslations from "../data/translations/sipx/sipx.en.json";
import sipxNbTranslations from "../data/translations/sipx/sipx.nb.json";

export class SipxTranslator extends ConfigurationTranslator {

    constructor( defaultLanguage: Language = Languages.English ) {
        super( defaultLanguage );

        try {

        } catch( error ) {

            //log.warn( "Error loading config cache", error );
            
            throw new Error( "Error constructing config" ); 
        }
    }

    override load(): void {
        super.load();
        this.loadTranslations( { translations: sipxEnTranslations, namespace: "sipx", language: Languages.English } );
        this.loadTranslations( { translations: sipxNbTranslations, namespace: "sipx", language: Languages.Norwegian } );
    }
}