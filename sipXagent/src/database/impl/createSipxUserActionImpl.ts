import {
    CollectionDatabase,
    DatabaseDocument,
    DatabasePlatforms,
    databaseServiceFactory
} from "@dao/database";
import { SipxUser, SipxUserDocumentName } from "@sipxdao";
import { AgentActionPlan } from "../../sdk/spec/agentAction";
import { CreateSipxUserAction } from "../spec/createSipxUserAction";

export class CreateSipxUserActionImpl implements CreateSipxUserAction {

    async plan( user: SipxUser ): Promise<AgentActionPlan> {

        const userName = user.id.value() ?? "";

        if( userName.length === 0 ) {
            throw new Error( "userName is required" );
        }

        return {
            summary: "Create sipXecs user " + userName,
            changes: [ {
                target: SipxUserDocumentName + "/" + userName,
                after: "Create sipXecs user " + userName
            } ],
            risk: "low"
        };
    }

    async apply( sourceUser: SipxUser, plan: AgentActionPlan ): Promise<SipxUser> {

        const userName = sourceUser.id.value() ?? "";

        if( userName.length === 0 || plan.changes[0]?.target !== SipxUserDocumentName + "/" + userName ) {
            throw new Error( "Create user plan does not match request" );
        }

        const databaseFactory = databaseServiceFactory.get()?.databaseFactory(
            DatabasePlatforms.Rest,
            "sipx"
        );

        if( databaseFactory == null ) {
            throw new Error( "sipX REST database factory is not initialized" );
        }

        const collection = databaseFactory.collectionDatabaseFromDocumentName(
            SipxUserDocumentName
        ) as CollectionDatabase<SipxUser> | undefined;

        if( collection == null ) {
            throw new Error( "users collection is not configured" );
        }

        const user = collection.newDocument();

        if( user == null ) {
            throw new Error( "Unable to create SipxUser document" );
        }

        user.id.setValue( userName );
        user.authId.setValue( userName );
        user.firstName.setValue( sourceUser.firstName.value() );
        user.lastName.setValue( sourceUser.lastName.value() );
        user.email.setValue( sourceUser.email.value() );
        user.pin.setValue( sourceUser.pin.value() );
        user.sipPassword.setValue( sourceUser.sipPassword.value() );

        await collection.createDocument( user );

        return user;
    }
}
