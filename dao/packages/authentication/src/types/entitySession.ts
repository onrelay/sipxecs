import { Authentication } from "./authentication";

export type EntitySession = {

    readonly sessionId: string;

    readonly authentication: Authentication;

    readonly createdAt: Date;

    readonly expiresAt?: Date;
};
