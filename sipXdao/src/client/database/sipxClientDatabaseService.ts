import { Context } from "@dao/common";
import { AbstractClientRestDatabaseAdapter, ClientRestDatabaseManager } from "@dao/client";
import { AbstractDatabaseService, DatabasePlatforms, GenericDatabaseFactory } from "@dao/database";
import { sipxRestDatabaseName } from "../../database/backends/rest/sipxRestDatabaseManager";

export class SipxClientDatabaseService extends AbstractDatabaseService {

    constructor( context: Context, private readonly serverUrl: string ) {

        super( context );
    }

    protected async onStart(): Promise<void> {

        await super.onStart();

        await this.addDatabaseFactory(
            new GenericDatabaseFactory(
                DatabasePlatforms.Rest,
                sipxRestDatabaseName,
                new ClientRestDatabaseManager( {
                    baseUrl: this.serverUrl,
                    clientEncryption: false,
                    useArchive: false,
                    transport: new AbstractClientRestDatabaseAdapter( this.serverUrl )
                } )
            )
        );
    }

    protected async onStop(): Promise<void> {}
}