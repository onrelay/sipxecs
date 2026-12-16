import { Context } from "@dao/common";
import { AbstractSecurityService } from "@dao/security";
import { SymmetricCipherImpl } from "@dao/server";

export class SipxServerSecurityService extends AbstractSecurityService {

    constructor( context: Context ) {
        super( context );
    }

    readonly symmetricCipher = new SymmetricCipherImpl();

    isRunning = false;
}
