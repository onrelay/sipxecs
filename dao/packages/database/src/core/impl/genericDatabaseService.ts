import { AbstractService, Context, Logger, LoggerFactory, Monitor, Observable, Observation, Observations } from "@dao/common";
import { DatabaseService, DatabaseServiceName } from "../spec/databaseService";
import { DatabaseFactory } from "../spec/databaseFactory";
import { AuthorizedEntity } from "../../documents/spec/authorizedEntity";
import { DatabasePlatform } from "../defs/databasePlatform";
import { SecurityService } from "@dao/security";

export let log : Logger;

export class GenericDatabaseService extends AbstractService implements DatabaseService  {

    constructor( 
        context : Context,
        databaseFactories?: DatabaseFactory[],
        securityService?: SecurityService ) {

        super( context );
        this.securityService = securityService;

        //log.traceIn( "constructor()");

        try {

            if( databaseFactories != null ) {
                for( const databaseFactory of databaseFactories ) {

                    this._databaseFactories.set( databaseFactory.databasePrefix(), databaseFactory );
                }
            }
            
            //log.traceOut( "constructor()");

        } catch( error ) {
            log.warn( "constructor()", "Error initializing database service", error );

            throw new Error( (error as any).message );
        }
    }

    protected async onStart() : Promise<void> {
        log = LoggerFactory.logger( this.name );
        log.traceInOut( "onStart()" );
    }

    protected async onStop() : Promise<void> {
        await this.setAuthorizedEntity( undefined );
    }

    async addDatabaseFactory( databaseFactory : DatabaseFactory ) : Promise<void> {

        log.traceIn( "addDatabaseFactory()", databaseFactory.databasePlatform, databaseFactory.databaseName );

        try {
            this._databaseFactories.set( 
                this.databasePrefix( databaseFactory.databasePlatform, databaseFactory.databaseName ),
                databaseFactory );

            log.traceOut( "addDatabaseFactory()" );

        } catch( error ) {
            log.warn( "addDatabaseFactory()", "Error adding database factory", error );

            throw new Error( (error as any).message );
        }
    }

    async removeDatabaseFactory(  
        databasePlatform : DatabasePlatform, 
        databaseName : string ) : Promise<boolean> {

        log.traceIn( "removeDatabaseFactory()", databasePlatform, databaseName );

        try {

            const databaseFactory = this._databaseFactories.get( 
                this.databasePrefix( databasePlatform, databaseName ) );

            if( databaseFactory == null ) {
                log.traceOut( "removeDatabaseFactory()", "not found" );
                return false;
            }

            await databaseFactory.databaseManager.clearAll()

            log.traceOut( "removeDatabaseFactory()", true );
            return true;

        } catch( error ) {
            log.warn( "addDatabaseFactory()", "Error adding database factory", error );

            throw new Error( (error as any).message );
        }
    }

    databaseFactory( databasePlatform : DatabasePlatform, databaseName : string ) : DatabaseFactory | undefined {

        return this._databaseFactories.get( 
            this.databasePrefix( databasePlatform, databaseName ) );
    }

    databasePrefix( databasePlatform : DatabasePlatform, databaseName : string ) {
        return "/" + databasePlatform + "/" + databaseName;
    }

    async updateAuthorizedEntity(
        entityCollectionName : string, 
        authId : string ) : Promise<AuthorizedEntity | undefined> {

        log.traceIn( "updateAuthorizedEntity()", authId );

        try {/*
            const databaseManager = 
                this.databaseFactory.databaseManagerFromCollectionName( 
                    entityCollectionName);

            const entity = await databaseManager.documentWithProperty( 
                this.databaseFactory.collectionGroupDatabaseFromCollectionName( entityCollectionName )!,
                "authId", authId ) as AuthorizedEntity;

            this.setAuthorizedEntity( entity );

            log.traceOut( "updateAuthorizedEntity()", entity != null ? entity.uri() : undefined  );
            return entity;
            */
           return undefined;

        } catch (error) {
            log.warn("updateAuthorizedEntity()", "Error querying entity with auth ID: " + authId, error);

            await this.setAuthorizedEntity( undefined );

            throw new Error( (error as any).message );
        }
    }

    async setAuthorizedEntity( entity? : AuthorizedEntity) : Promise<void> {

        log.traceIn( "setAuthorizedEntity()", entity?.uri() );

        try {
            if( entity == null && this._authorizedEntity == null ) {

                log.traceOut( "setAuthorizedEntity()", "no change, already cleared" );
                return;
            }

            if( entity == null && this._authorizedEntity != null ) {

                delete this._authorizedEntity;

                await this.clearAuthorizedEntityKeys();

                log.traceOut( "setAuthorizedEntity()", "cleared authorized entity" );
                return;
            }

            if( entity!.id.value() == null ) {

                throw new Error( "Authorized entity must have a valid document ID");
            }

            this._authorizedEntity = entity;
            await this.updateAuthorizedEntityKeys();
            log.traceOut( "setAuthorizedEntity()", "updated authorized entity" );

        } catch (error) {
            log.warn("init()", "Error setting authorized entity", error);

            await this.clearAuthorizedEntityKeys();
            delete this._authorizedEntity;

            throw new Error( (error as any).message );
        }

    }

    authorizedEntity() : AuthorizedEntity | undefined {

        return this._authorizedEntity;
    }

    
    async clearAuthorizedEntityKeys() : Promise<void> {
    }

    async updateAuthorizedEntityKeys() : Promise<void> {
        /*
        try {
            //log.traceIn( "updateAuthenticatedEntityKeys()" );

            if( this.symmetricCipher.defaultKey() === undefined ) {

                let defaultKey;

                if( application!.environment === Environments.Client ) {
                    defaultKey = this.authenticatedEntity?.claims.get("defaultKey")?.value;
                }
                else {
                    const defaultKeyId = this.context.configuration.config(
                        SecurityConfigurationName, "defaultKeyId")!;
    
                    defaultKey = await this.keyManager?.symmetricKey( defaultKeyId );
                }

                this.symmetricCipher.setDefaultKey( defaultKey == null ? null : defaultKey );

                log.debug( "updateCurrentKeys()", "updated default", defaultKey == null ? null : defaultKey.id) ;
            }

            const authId = this.authenticatedEntity?.authId;

            //log.debug( "updateCurrentKeys()", {organizationId} );

            if( authId != null ) {

                const key = this.symmetricCipher.key();

                //log.debug( "updateCurrentKeys()", "key", key?.id );

                if( key === undefined || (key != null && key.id !== authId ) ) { 

                    let key;

                    if( this.context.environment === Environments.Client ) {

                        key = this.authenticatedEntity?.claims.get("key")?.value;
                    }
                    else {
                        key = await this.keyManager?.symmetricKey( authId );
                    }

                    this.symmetricCipher.setKey( key == null ? null : key );

                    log.debug( "updateKeys()", "updated", key == null ? null : key.id ) ;
                }
            }

            //log.traceOut( "updateAuthenticatedEntityKeys()" ) ; 

        } catch (error) {
            log.warn( "updateKeys()", "Failed to update cipher keys", error ) ;

            this.symmetricCipher.setDefaultKey( null );

            this.symmetricCipher.setKey( null );

            throw new Error( (error as any).message );
        }
        */
    }



    readonly name = DatabaseServiceName;

    readonly securityService?: SecurityService;

    isRunning = false;

    readonly _databaseFactories = new Map<string,DatabaseFactory>();

    private _authorizedEntity? : AuthorizedEntity;

}
