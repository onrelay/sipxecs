import { ServiceFactory } from "@dao/common"
import { AuthorizationService } from "../spec/authorizationService";

export class AuthorizationServiceFactory extends ServiceFactory<AuthorizationService> {}

export const authorizationServiceFactory = new AuthorizationServiceFactory();
