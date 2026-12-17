
import { GenericDatabaseDocument } from "../../core/impl/genericDatabaseDocument";
import { CollectionDatabase } from "../../core/spec/collectionDatabase";
import { log } from "../../core/impl/genericDatabaseService";
import { CollectionProperty } from "../../properties/spec/collectionProperty";
import { Key, KeysCollectionName } from "../spec/key";
import { CollectionPropertyImpl } from "../../properties/impl/collectionPropertyImpl";
import { KeyFormats, KeyStatuses, KeyTypes } from "@dao/security";
import { TextProperty } from "../../properties/spec/textProperty";
import { TextPropertyImpl } from "../../properties/impl/textPropertyImpl";
import { AuthorizedEntity } from "../spec/authorizedEntity";
import { Authorization, AuthorizationType, AuthorizationTypes, ListSeparator, MultipleWildcard, NamespaceSeparator, SingleWildcard } from "@dao/common";
import { DatabaseEntity } from "../../core/spec/databaseEntity";

export abstract class AbstractAuthorizedEntity extends GenericDatabaseDocument implements AuthorizedEntity {

    constructor( entityDocumentName : string, entityCollection : CollectionDatabase<AuthorizedEntity>, documentPath? : string ) {

        super( entityDocumentName, entityCollection, documentPath ); 

        try {
            this.authId = new TextPropertyImpl( this );

            this.keys = new CollectionPropertyImpl<Key>( this, KeysCollectionName );

            const configuredRules: unknown = this.databaseFactory().databaseService.context.configuration.config(
                "authorizations", entityDocumentName
            );
            if( !Array.isArray( configuredRules ) ) {
                throw new Error( "Invalid authorization rules for " + entityDocumentName );
            }
            for( const rule of configuredRules ) {
                if( !AbstractAuthorizedEntity.isAuthorization( rule ) ) {
                    throw new Error( "Invalid authorization rule for " + entityDocumentName );
                }
                this.authorizations.push( {
                    namespace: rule.namespace,
                    authorizationTypes: [...rule.authorizationTypes]
                } );
            }

            //log.traceInOut( "constructor()", OrganizationsCollection );

        } catch( error ) {

            log.warn( "constructor()", "Error initializing entity", error );
            
            throw error;
        }
    }

    private static isAuthorizationType( value: unknown ): value is AuthorizationType {
        return typeof value === "string" && Object.values<string>( AuthorizationTypes ).includes( value );
    }

    private static isAuthorization( value: unknown ): value is Authorization {
        if( value == null || typeof value !== "object" || Array.isArray( value ) ) {
            return false;
        }
        const rule = value as Record<string, unknown>;
        return typeof rule.namespace === "string" && rule.namespace.trim().length > 0 &&
            Array.isArray( rule.authorizationTypes ) &&
            rule.authorizationTypes.every( AbstractAuthorizedEntity.isAuthorizationType );
    }

    isAuthorized( authorizationType : AuthorizationType, namespace : string ) : boolean {
        const authorization = this.authorizations.find( rule => this.matchesNamespace( rule.namespace, namespace ) );
        if( authorization == null || authorizationType === AuthorizationTypes.None ) {
            return false;
        }
        return authorization.authorizationTypes.includes( AuthorizationTypes.All ) ||
            authorization.authorizationTypes.includes( authorizationType ) ||
            ( authorization.authorizationTypes.includes( AuthorizationTypes.Write ) &&
                ( authorizationType === AuthorizationTypes.Create ||
                  authorizationType === AuthorizationTypes.Update ||
                  authorizationType === AuthorizationTypes.Delete ) );
    }

    allowList( databaseEntity : DatabaseEntity ) : boolean {
        return this.isAuthorized( AuthorizationTypes.List, databaseEntity.namespace() );
    }

    allowCreate( databaseEntity : DatabaseEntity ) : boolean {
        return this.isAuthorized( AuthorizationTypes.Create, databaseEntity.namespace() );
    }

    allowRead( databaseEntity : DatabaseEntity ) : boolean {
        return this.isAuthorized( AuthorizationTypes.Read, databaseEntity.namespace() );
    }

    allowUpdate( databaseEntity : DatabaseEntity ) : boolean {
        return this.isAuthorized( AuthorizationTypes.Update, databaseEntity.namespace() );
    }

    allowDelete( databaseEntity : DatabaseEntity ) : boolean {
        return this.isAuthorized( AuthorizationTypes.Delete, databaseEntity.namespace() );
    }

    private matchesNamespace( pattern : string, namespace : string ) : boolean {
        const patternElements = pattern.split( NamespaceSeparator );
        const namespaceElements = namespace.split( NamespaceSeparator );
        const matches = ( patternIndex : number, namespaceIndex : number ) : boolean => {
            if( patternIndex === patternElements.length ) {
                return true;
            }
            const element = patternElements[patternIndex];
            if( element === MultipleWildcard ) {
                if( patternIndex === patternElements.length - 1 ) {
                    return namespaceIndex < namespaceElements.length;
                }
                for( let index = namespaceIndex; index <= namespaceElements.length; index++ ) {
                    if( matches( patternIndex + 1, index ) ) {
                        return true;
                    }
                }
                return false;
            }
            if( namespaceIndex >= namespaceElements.length ||
                !element.split( ListSeparator ).some( alternative =>
                    ( alternative === SingleWildcard && namespaceElements[namespaceIndex].length > 0 ) ||
                    this.matchesNamespaceAlternative( alternative, namespaceElements[namespaceIndex] ) ) ) {
                return false;
            }
            return matches( patternIndex + 1, namespaceIndex + 1 );
        };
        return matches( 0, 0 );
    }

    private matchesNamespaceAlternative( alternative : string, namespaceElement : string ) : boolean {
        const placeholder = /^\{([^{}]+)\}$/.exec( alternative );
        if( placeholder == null ) {
            return alternative === namespaceElement;
        }
        const property = this.property( placeholder[1] );
        if( property == null || property.parent !== this ) {
            throw new Error( "Authorization namespace references unknown entity property: " + placeholder[1] );
        }
        const value = property.namespaceValue();
        return value != null && namespaceElement.length > 0 &&
            value.split( ListSeparator ).some( item => item.length > 0 && item === namespaceElement );
    }

    readonly authorizations : Authorization[] = [];

    async updateKeys() : Promise<boolean> {

        try {
            log.traceIn("updateKeys()", this.title.value() );

            let changed = false;

            const keys = await this.keys.collection().documents();

            let entitySecret : Key | undefined;

            for( const key of keys.values() ) {

                if( key.keyType.value() === KeyTypes.Symmetric ) {
                    entitySecret = key;
                    break;
                }
            }

            if( entitySecret == null ) {

                entitySecret = this.keys.collection().newDocument();

                entitySecret.keyType.setValue( KeyTypes.Symmetric );

                entitySecret.keyFormat.setValue( KeyFormats.AES256 );

                entitySecret.keyStatus.setValue( KeyStatuses.Requested );

                entitySecret.keyVault.setValue( this.databaseFactory().databaseService.securityService?.keyManager?.keyVault );
            }

            switch( entitySecret.keyStatus.value() )
            {
                case KeyStatuses.Requested:
                {
                    const symmetricKey = await this.databaseFactory().databaseService.securityService?.keyManager?.createSymmetricKey(
                        this.authId.value()!, 
                        entitySecret.secretKey.value(),
                        this.title.value() == null ? undefined : 
                        {
                            "entity": this.title.value()!.replace(" ", "-").toLowerCase() 
                        } );
    
                    if( symmetricKey != null ) {
    
                        entitySecret.keyStatus.setValue( KeyStatuses.Enabled );
    
                        const versionNumber = Object.keys( symmetricKey.versions ).pop()!;
    
                        entitySecret.version.setValue( +versionNumber );
    
                        if( entitySecret.id.value() == null ) {
                            await entitySecret.create();
                        }
                        else {
                            await entitySecret.update();
                        }

                        changed = true;
                    }
                    break;
                }

                case KeyStatuses.Enabled:
                {
                    const symmetricKey = await this.databaseFactory().databaseService.securityService?.keyManager?.symmetricKey( this.authId.value()! );
    
                    if( symmetricKey != null && symmetricKey.status !== KeyStatuses.Enabled ) {
    
                        this.databaseFactory().databaseService.securityService!.keyManager!.enableSymmetricKey( this.authId.value()! );

                        changed = true;
                    }
                    break;
                }

                case KeyStatuses.Disabled:
                {
                    const symmetricKey = await this.databaseFactory().databaseService.securityService?.keyManager?.symmetricKey( this.authId.value()! );
    
                    if( symmetricKey != null && symmetricKey.status !== KeyStatuses.Disabled ) {
    
                        this.databaseFactory().databaseService.securityService!.keyManager!.disableSymmetricKey( this.authId.value()! );

                        changed = true;
                    }
                    break;
                }
            }

            log.traceOut("updateOrganizationKeys()", {changed} );
            return changed;

        } catch (error) {
            log.warn("Error updating organization keys", error );

            return false;
        }
    }

    async disableKeys() : Promise<boolean> {

        try {
            log.traceIn("disableKeys()", this.title.value() );

            let changed = false;

            const keys = await this.keys.collection().documents();

            let entitySecret : Key | undefined;

            for( const key of keys.values() ) {

                if( key.keyType.value() === KeyTypes.Symmetric ) {
                    entitySecret = key;
                    break;
                }
            }

            if( entitySecret == null ) {

                log.traceOut("disableOrganizationKeys()", "not found" );
                return false;
            }

            switch( entitySecret.keyStatus.value() )
            {
                case KeyStatuses.Enabled:
                {
                    const symmetricKey = await this.databaseFactory().databaseService.securityService?.keyManager?.symmetricKey( this.id.value()! );
        
                    if( symmetricKey != null && symmetricKey.status !== KeyStatuses.Disabled  ) {
    
                        this.databaseFactory().databaseService.securityService!.keyManager!.disableSymmetricKey( this.id.value()! );
                        changed = true;
                    }
                    break;
                }
            }

            log.traceOut("disableOrganizationKeys()" );
            return changed;

        } catch (error) {
            log.warn("Error disabling organization keys", error );

            return false;
        }
    }

    readonly authId : TextProperty;
    
    readonly keys : CollectionProperty<Key>;
    
}
