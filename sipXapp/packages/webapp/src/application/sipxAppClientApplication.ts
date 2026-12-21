import { Languages, Target } from "@dao/common";
import { SipxClientApplication, SipxClientAuthenticationService } from "@sipxdao";
import { SipxAppConfigurationManager } from "sipxapp-configuration";
import sipxAppEnTranslations from "../data/translations/sipxapp.en.json";
import sipxAppNbTranslations from "../data/translations/sipxapp.nb.json";

export class SipxAppClientApplication extends SipxClientApplication {

    constructor( target: Target, serverUrl: string ) {
        super( {
            target,
            configuration: new SipxAppConfigurationManager( target ),
            authentication: ( context, serverUrl ) => new SipxClientAuthenticationService( context, serverUrl ),
            serverUrl
        } );
        this.context.translator.loadTranslations( { translations: sipxAppEnTranslations, namespace: "sipxapp", language: Languages.English } );
        this.context.translator.loadTranslations( { translations: sipxAppNbTranslations, namespace: "sipxapp", language: Languages.Norwegian } );
    }
}