import { ServiceFactory } from "@dao/common";
import { SecurityService } from "../spec/securityService";

export class SecurityServiceFactory extends ServiceFactory<SecurityService> {}

export const securityServiceFactory = new SecurityServiceFactory();