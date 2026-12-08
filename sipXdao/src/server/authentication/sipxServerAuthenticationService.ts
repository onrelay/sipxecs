import { Context } from "@dao/common";
import { AbstractSipxAuthenticationService } from "../../authentication/abstractSipxAuthenticationService";

export class SipxServerAuthenticationService extends AbstractSipxAuthenticationService {

    constructor( context : Context ) {

        super( context );
    }
}
