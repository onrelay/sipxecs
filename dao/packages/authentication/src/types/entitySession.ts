import { Authentication } from "./authentication";

export type AuthenticationSessionId = string;

export type EntitySession = {

    readonly sessionId: AuthenticationSessionId;

    readonly authentication: Authentication;

    readonly createdAt: Date;

    readonly expiresAt?: Date;
};
