import { AuthenticatedEntity } from "./authenticatedEntity";

export type AuthenticationSessionId = string;

export type EntitySession = {

    readonly sessionId: AuthenticationSessionId;

    readonly authenticatedEntity: AuthenticatedEntity;

    readonly createdAt: Date;

    readonly expiresAt?: Date;
};
