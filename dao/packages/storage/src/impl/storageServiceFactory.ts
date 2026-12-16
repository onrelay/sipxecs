import { ServiceFactory } from "@dao/common";
import { StorageService } from "../spec/storageService";

export class StorageServiceFactory extends ServiceFactory<StorageService> {}

export const storageServiceFactory = new StorageServiceFactory();
