import { Context } from "@dao/common";
import { AbstractClientRestDatabaseAdapter, ClientRestDatabaseManager } from "@dao/client";
import { DatabasePlatforms, GenericDatabaseFactory, GenericDatabaseService } from "@dao/database";
import { SecurityService } from "@dao/security";
import { sipxRestDatabaseName } from "../../database/backends/rest/sipxRestDatabaseManager";

export class SipxClientDatabaseService extends GenericDatabaseService {

    constructor(
        context: Context,
        private readonly serverUrl: string,
        securityService: SecurityService
    ) {

        super( context, undefined, securityService );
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
                } ),
                this
            )
        );
    }

    protected async onStop(): Promise<void> {}
}