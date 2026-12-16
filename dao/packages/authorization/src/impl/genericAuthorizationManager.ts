import { AuthorizationType, AuthorizationTypes } from "../defs/authorizationType";
import { AuthorizationManager } from "../spec/authorizationManager";
import { Authorization } from "../types/authorization";

export const NamespaceSeparator = ":";

export class GenericAuthorizationManager implements AuthorizationManager {

    constructor( authorization : Authorization ) {

        this.authorization = authorization;
    }

    uri() : string {

        return this.authorization.namespace + NamespaceSeparator + ( this.authorization.key ?? "" ) + 
            NamespaceSeparator + this.authorization.authorizationType;
    }

    authorizes( authorizationType : AuthorizationType, namespace : string, key? : string ) : boolean {

        if( !this.matchesNamespace( namespace ) || !this.matchesKey( key ) ) {
            return false;
        }

        if( this.authorization.authorizationType === authorizationType ) {
            return true;
        }

        if( this.authorization.authorizationType !== AuthorizationTypes.Write ) {
            return false;
        }

        if( authorizationType === AuthorizationTypes.Create ||
            authorizationType === AuthorizationTypes.Update ||
            authorizationType === AuthorizationTypes.Delete ) {
            return true;
        }

        return false;
    }

    // A parent namespace also authorizes its nested namespaces, so "A" covers "A:B".
    protected matchesNamespace( namespace : string ) : boolean {

        return this.authorization.namespace === namespace ||
            namespace.startsWith( this.authorization.namespace + NamespaceSeparator );
    }

    // An undefined key grants the whole namespace; subclasses widen this, e.g. for hierarchical paths.
    protected matchesKey( key? : string ) : boolean {

        return this.authorization.key == null || this.authorization.key === key;
    }

    readonly authorization : Authorization
}
