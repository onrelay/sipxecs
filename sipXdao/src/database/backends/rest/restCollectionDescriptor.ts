import { DatabaseOperationType, EncodingType, HttpOperation } from "@dao/database";

export type RestOperation = {
    method: HttpOperation;
    url: string;
    format: EncodingType;
};

export type RestQuery = {
    url: string;
    format: EncodingType;
};

export type RestCollectionDescriptor = {
    itemTag?: string;
    queries?: Record<string, RestQuery>;
    operations: Partial<Record<DatabaseOperationType, RestOperation>>;
};

export type RestConfiguration = {
    collections: Record<string, RestCollectionDescriptor>;
};
