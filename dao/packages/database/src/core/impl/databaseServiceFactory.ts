import { DatabaseService } from "../spec/databaseService";
import { ServiceFactory } from "@dao/common";

export class DatabaseServiceFactory extends ServiceFactory<DatabaseService> {}

export const databaseServiceFactory = new DatabaseServiceFactory();