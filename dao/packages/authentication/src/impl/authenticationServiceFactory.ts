import { ServiceFactory } from "@dao/common"
import { AuthenticationService } from "../spec/authenticationService";

export class AuthenticationServiceFactory extends ServiceFactory<AuthenticationService> {}

export const authenticationServiceFactory = new AuthenticationServiceFactory();