import type { RestRequestContext } from "./restServer";

export abstract class AbstractServerRestAdapter {

    abstract handleRequest( requestContext: RestRequestContext ): Promise<void>;
}