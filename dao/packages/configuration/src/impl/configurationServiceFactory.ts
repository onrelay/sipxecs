import { ServiceFactory } from "@dao/common"
import { ConfigurationService } from "../spec/configurationService";

export class ConfigurationServiceFactory extends ServiceFactory<ConfigurationService> {}

export const configurationServiceFactory = new ConfigurationServiceFactory();
