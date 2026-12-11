import { AbstractApplication } from "@dao/common";
import { CollectionDatabase, GenericDatabaseFactory, Group, Setting, User } from "@dao/database";
import { AbstractSipxGroup } from "../database/base/abstractSipxGroup";
import { AbstractSipxUser } from "../database/base/abstractSipxUser";
import { SipxSettingImpl } from "../database/impl/sipxSettingImpl";
import { SipxGroupDocumentName } from "../database/spec/sipxGroup";
import { SipxSettingDocumentName } from "../database/spec/sipxSetting";
import { SipxUserDocumentName } from "../database/spec/sipxUser";

export const SipxApplicationName = "sipx";

export abstract class AbstractSipxApplication extends AbstractApplication {

	async start(): Promise<void> {
		await super.start();
		GenericDatabaseFactory.registerDocument( SipxUserDocumentName,
			( name, collection, uri ) => new AbstractSipxUser( name, collection as CollectionDatabase<User>, uri ) );
		GenericDatabaseFactory.registerDocument( SipxGroupDocumentName,
			( _name, collection, uri ) => new AbstractSipxGroup( collection as CollectionDatabase<Group>, uri ) );
		GenericDatabaseFactory.registerDocument( SipxSettingDocumentName,
			( _name, collection, uri ) => new SipxSettingImpl( collection as CollectionDatabase<Setting>, uri ) );
	}
}
