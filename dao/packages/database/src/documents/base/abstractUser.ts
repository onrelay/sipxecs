import { CollectionDatabase } from "../../core/spec/collectionDatabase";
import { User } from "../spec/user";
import { DefinitionProperty } from "../../properties/spec/definitionProperty";
import { DefinitionPropertyImpl } from "../../properties/impl/definitionPropertyImpl";
import { log } from "../../core/impl/genericDatabaseService";
import { CountryPropertyImpl } from "../../properties/impl/countryPropertyImpl";
import { CountryProperty } from "../../properties/spec/countryProperty";
import { Language, LanguageName, Languages } from "@dao/common";
import { AbstractAuthorizedEntity } from "./abstractAuthorizedEntity";
import { TextProperty } from "../../properties/spec/textProperty";
import { PhoneNumberProperty } from "../../properties/spec/phoneNumberProperty";
import { DateProperty } from "../../properties/spec/dateProperty";
import { TextPropertyImpl } from "../../properties/impl/textPropertyImpl";
import { TextType, TextTypes } from "../../core/defs/textType";
import { PhoneNumberPropertyImpl } from "../../properties/impl/phoneNumberPropertyImpl";
import { DatePropertyImpl } from "../../properties/impl/datePropertyImpl";

export abstract class AbstractUser extends AbstractAuthorizedEntity implements User {

    constructor( 
        userDocumentName : string,
        userCollection : CollectionDatabase<User>, 
        documentPath? : string  ) {   

        super( userDocumentName, userCollection, documentPath );

        try {

            this.country = new CountryPropertyImpl( this );
            
            this.language = new DefinitionPropertyImpl<Language>( 
                this, LanguageName, Languages );

            this.email = new TextPropertyImpl( this, TextTypes.Email );

            this.phoneNumber = new PhoneNumberPropertyImpl( this, this.country ); 

            this.firstName = new TextPropertyImpl( this );

            this.lastName = new TextPropertyImpl( this );

            this.dateOfBirth = new DatePropertyImpl( this );

            //log.traceInOut( "constructor()", KeysCollection ); 

        } catch( error ) {

            log.warn( "constructor()", "Error initializing key", error );
            
            throw new Error( (error as any).message );
        }
    }

    async onCreate() : Promise<void> {

        //log.traceIn( "onCreate()" );

        try {

            await super.onCreate();
    
            //log.traceOut( "onCreate()" );
  
        } catch( error ) {
            
            log.warn( "onCreate()", "Error handling created notification", error );
  
            throw new Error( (error as any).message );
        }
    }

    async onUpdate() : Promise<void> {

        //log.traceIn( "onUpdate()" );

        try {

            await super.onUpdate();
    
            //log.traceOut( "onUpdate()" );
  
        } catch( error ) {
            
            log.warn( "onUpdated()", "Error handling updated notification", error );
  
            throw new Error( (error as any).message );
        }
    }

    async onDelete() : Promise<void> {

        //log.traceIn( "onDelete()" );

        try {

            await super.onDelete();
    
            //log.traceOut( "onDelete()" );
  
        } catch( error ) {
            
            log.warn( "onDelete()", "Error handling deleted notification", error );
  
            throw new Error( (error as any).message );
        }
    }

    readonly country : CountryProperty;

    readonly language : DefinitionProperty<Language>;   

    readonly email : TextProperty;
        
    readonly phoneNumber : PhoneNumberProperty;
    
    readonly firstName : TextProperty;
        
    readonly lastName : TextProperty;
    
    readonly dateOfBirth : DateProperty;
     
}
