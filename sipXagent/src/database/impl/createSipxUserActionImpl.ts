import {
    CollectionDatabase,
    DatabaseDocument,
    DatabasePlatforms,
    databaseServiceFactory
} from "@dao/database";
import { SipxUser, SipxUserDocumentName } from "@sipxdao";
import {
    CreateSipxUserAction,
    CreateSipxUserPlan,
    CreateSipxUserRequest,
    CreateSipxUserResult
} from "../spec/createSipxUserAction";

export class CreateSipxUserActionImpl implements CreateSipxUserAction {

    async plan( request: CreateSipxUserRequest ): Promise<CreateSipxUserPlan> {

        const userName = request.userName.trim();

        if( userName.length === 0 ) {
            throw new Error( "userName is required" );
        }

        return {
            summary: `Create sipXecs user ${userName}`,
            userName,
            risk: "low"
        };
    }

    async apply( request: CreateSipxUserRequest, plan: CreateSipxUserPlan ): Promise<CreateSipxUserResult> {

        if( plan.userName !== request.userName.trim() ) {
            throw new Error( "Create user plan does not match request" );
        }

        const databaseFactory = databaseServiceFactory?.get().databaseFactory(
            DatabasePlatforms.Rest,
            "sipx"
        );

        if( databaseFactory == null ) {
            throw new Error( "sipX REST database factory is not initialized" );
        }

        const collection = databaseFactory.collectionDatabaseFromDocumentName(
            SipxUserDocumentName
        ) as CollectionDatabase<DatabaseDocument> | undefined;

        if( collection == null ) {
            throw new Error( "users collection is not configured" );
        }

        const user = collection.newDocument() as SipxUser | undefined;

        if( user == null ) {
            throw new Error( "Unable to create SipxUser document" );
        }

        user.id.setValue( plan.userName );
        user.authId.setValue( plan.userName );
        user.userName.setValue( plan.userName );
        user.firstName.setValue( request.firstName );
        user.lastName.setValue( request.lastName );

        if( request.emailAddress != null ) {
            user.email.setValue( request.emailAddress );
        }

        if( request.pin != null ) {
            user.pin.setValue( request.pin );
        }

        if( request.sipPassword != null ) {
            user.sipPassword.setValue( request.sipPassword );
        }

        await collection.createDocument( user );

        return {
            ok: true,
            uri: user.uri(),
            summary: `Created sipXecs user ${plan.userName}`
        };
    }
}
