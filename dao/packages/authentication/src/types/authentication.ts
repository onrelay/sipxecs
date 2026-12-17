import { AuthorizedEntityType } from "../defs/authorizedEntityType";
import { AuthenticationMethod } from "../defs/authenticationMethod";
import { AuthenticationClaim } from "./authenticationClaim";

export type Authentication = {

    claims: Map<string,AuthenticationClaim>; 

    authenticationMethod: AuthenticationMethod;

    authorizedEntityType : AuthorizedEntityType;

    authorizedEntityCollectionName : string;

    authId : string;

    pinRequired : boolean;

    magicLinkRequired : boolean;

};
