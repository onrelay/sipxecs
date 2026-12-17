import { IncomingMessage, ServerResponse } from "node:http";
import { Authentication } from "@dao/authentication";

export type RestRequestContext = {
    request: IncomingMessage;
    response: ServerResponse;
    sessionId?: string;
    authentication?: Authentication;
    databasePlatform?: string;
    databaseName?: string;
};
