
import { GenericDatabaseDocument } from "../../core/impl/genericDatabaseDocument";
import { CollectionDatabase } from "../../core/spec/collectionDatabase";
import { log } from "../../core/impl/genericDatabaseService";
import { CollectionProperty } from "../../properties/spec/collectionProperty";
import { Key, KeysCollectionName } from "../spec/key";
import { CollectionPropertyImpl } from "../../properties/impl/collectionPropertyImpl";
import { KeyFormats, KeyStatuses, KeyTypes } from "@dao/security";
import { TextProperty } from "../../properties/spec/textProperty";
import { TextPropertyImpl } from "../../properties/impl/textPropertyImpl";
import { Entity } from "../spec/entity";

export abstract class AbstractEntity extends GenericDatabaseDocument implements Entity {

    constructor( entityDocumentName : string, entityCollection : CollectionDatabase<Entity>, documentPath? : string ) {

        super( entityDocumentName, entityCollection, documentPath ); 

        try {
            this.authId = new TextPropertyImpl( this );

            this.keys = new CollectionPropertyImpl<Key>( this, KeysCollectionName );

            //log.traceInOut( "constructor()", OrganizationsCollection );

        } catch( error ) {

            log.warn( "constructor()", "Error initializing entity", error );
            
            throw new Error( (error as any).message );
        }
    }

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
