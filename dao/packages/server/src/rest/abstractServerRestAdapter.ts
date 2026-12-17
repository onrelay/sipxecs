import type { RestRequestContext } from "./restRequestContext";

export abstract class AbstractServerRestAdapter {

    abstract handleRequest( requestContext: RestRequestContext ): Promise<void>;
}