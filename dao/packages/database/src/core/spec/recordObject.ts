import { DatabaseRecord } from "../types/databaseRecord";

export interface RecordObject {

    fromRecord( record: DatabaseRecord ): void;

    toRecord( force?: boolean ): Promise<DatabaseRecord>;
}
