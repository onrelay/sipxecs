import { DatabaseOperationType, EncodingType, HttpOperation, PropertyType, PropertyTypes } from "@dao/database";

export { PropertyTypes };


export type RestOperation = {
    method: HttpOperation;
    url: string;
};

export type RestCollectionDescriptor = {
    document: string;
    format: EncodingType;
    propertyKey?: string;
    propertyType?: PropertyType;
    operations: Partial<Record<DatabaseOperationType, RestOperation>>;
};

export type RestConfiguration = {
    collections: Record<string, RestCollectionDescriptor>;
};
