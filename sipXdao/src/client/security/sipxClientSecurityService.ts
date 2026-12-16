import { Context } from "@dao/common";
import { AbstractSecurityService, SymmetricCipher, SymmetricKey } from "@dao/security";

class ClientSymmetricCipher implements SymmetricCipher {

    encrypt( data: unknown ): string | undefined {
        return data == null ? undefined : JSON.stringify( data );
    }

    decrypt( encryptedJson: string ): unknown {
        try {
            return JSON.parse( encryptedJson );
        } catch {
            return undefined;
        }
    }

    isEncrypted( data: unknown ): boolean {
        if( typeof data !== "string" ) {
            return false;
        }

        try {
            const parsedData = JSON.parse( data );
            return parsedData?.iv != null && parsedData?.content != null;
        } catch {
            return false;
        }
    }

    setDefaultKey( _defaultKey: SymmetricKey | null | undefined ): void {}

    defaultKey(): SymmetricKey | null | undefined {
        return undefined;
    }

    setKey( _key: SymmetricKey | null | undefined ): void {}

    key(): SymmetricKey | null | undefined {
        return undefined;
    }
}

export class SipxClientSecurityService extends AbstractSecurityService {

    constructor( context: Context ) {
        super( context );
    }

    readonly symmetricCipher = new ClientSymmetricCipher();

    isRunning = false;
}
