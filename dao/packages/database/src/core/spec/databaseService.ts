import { Service } from "@dao/common";
import { DatabaseFactory } from "./databaseFactory";
import { AuthorizedEntity } from "../../documents/spec/authorizedEntity";
import { DatabasePlatform } from "../defs/databasePlatform";
import { SecurityService } from "@dao/security";

export const DatabaseServiceName = "database";

export const DatabasesConfigurationName = "databases";

export const CollectionGroupPathSuffix = "-group";

export const NewObjectId = "new";

export const TemplatePathKey = "template";

export const IdSuffix = "Id";
export const IdsSuffix = "Ids";

export const OwnerIds = "ownerIds";

export const ChangesCollection = "changes";

export const TemplatesCollection = "templates";


export interface DatabaseService extends Service {

    start() : Promise<void>;

    updateAuthorizedEntity(
        entityCollectionName : string, 
        authId : string ) : Promise<AuthorizedEntity | undefined>;

    setAuthorizedEntity( entity? : AuthorizedEntity) : Promise<void>;

    authorizedEntity() : AuthorizedEntity | undefined;

    updateAuthorizedEntityKeys() : Promise<void>;

    clearAuthorizedEntityKeys() : Promise<void>;

    readonly securityService?: SecurityService;

    addDatabaseFactory( databaseFactory : DatabaseFactory ) : Promise<void>;

    removeDatabaseFactory(  
        databasePlatform : DatabasePlatform, 
        databaseName : string ) : Promise<boolean>;

    databaseFactory( 
        databasePlatform : DatabasePlatform, 
        databaseName : string ) : DatabaseFactory | undefined;

    databasePrefix( databasePlatform : DatabasePlatform, databaseName : string ) : string;
}
