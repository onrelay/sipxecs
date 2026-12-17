import { AbstractSipxGroup } from "./abstractSipxGroup";
import { AbstractUser, BooleanPropertyImpl, CollectionDatabase, Database, DatabaseRecord, ReferenceHandle, ReferencesProperty, ReferencesPropertyImpl, SubdocumentPropertyImpl, TextProperty, TextPropertyImpl, TextsProperty, TextsPropertyImpl, TextTypes, User, XmlObject } from "@dao/database";
import { SipxGroup, SipxGroupDocumentName } from "../spec/sipxGroup";
import { SipxUser, SipxUserDocumentName } from "../spec/sipxUser";
import { SipxUserProfileImpl } from "./sipxUserProfileImpl";

export class SipxUserImpl extends AbstractUser implements SipxUser, XmlObject {

    static isValidSipxUserId( userId: string ): boolean {
        return userId.length > 0 && !/[\/\\?#%:]/.test( userId ) &&
            ![".", "..", "new"].includes( userId );
    }

    constructor( userCollection: CollectionDatabase<User>, documentPath?: string ) {
        super( SipxUserDocumentName, userCollection, documentPath );

        this.sipxId = new TextPropertyImpl( this );
        this.pin = new TextPropertyImpl( this, TextTypes.Password );
        this.sipPassword = new TextPropertyImpl( this, TextTypes.Password );
        this.voicemailPin = new TextPropertyImpl( this, TextTypes.Password );
        this.branchName = new TextPropertyImpl( this );
        this.notified = new BooleanPropertyImpl( this );
        this.userProfile = new SubdocumentPropertyImpl( this, () => new SipxUserProfileImpl( this ) );
        this.aliases = new TextsPropertyImpl( this );
        this.permissions = new TextsPropertyImpl( this );
        this.groups = new ReferencesPropertyImpl<SipxGroup>(
            this,
            () => {
                const groupCollection = this.databaseFactory()
                    .collectionDatabaseFromDocumentName( SipxGroupDocumentName ) as CollectionDatabase<SipxGroup> | undefined;

                return groupCollection != null
                    ? [ groupCollection as Database<SipxGroup> ]
                    : [];
            }
        );

    }

    readonly sipxId: TextProperty;
    readonly pin: TextProperty;
    readonly sipPassword: TextProperty;
    readonly voicemailPin: TextProperty;
    readonly branchName: TextProperty;
    readonly notified: BooleanPropertyImpl;
    readonly userProfile: SubdocumentPropertyImpl<SipxUserProfileImpl>;
    readonly groups: ReferencesProperty<SipxGroup>;
    readonly aliases: TextsProperty;
    readonly permissions: TextsProperty;

    override fromRecord( record: DatabaseRecord ): void {
        super.fromRecord( record );
        this.rememberEmailValues();
    }

    override async toRecord( force?: boolean ): Promise<DatabaseRecord> {
        this.synchronizeEmail();
        return super.toRecord( force );
    }

    override fromJson( json: string ): void {
        let value: unknown;
        try {
            value = JSON.parse( json );
        } catch {
            throw new Error( "Invalid sipX user JSON" );
        }
        if( value == null || typeof value !== "object" || Array.isArray( value ) ) {
            throw new Error( "Invalid sipX user JSON" );
        }
        const user = value as Record<string, unknown>;
        if( typeof user.userName !== "string" || !SipxUserImpl.isValidSipxUserId( user.userName ) ) {
            throw new Error( "sipX user JSON has missing or unsupported userName" );
        }
        const text = ( field: string ): string | undefined => {
            const property = user[field];
            if( property == null ) {
                return undefined;
            }
            if( typeof property !== "string" ) {
                throw new Error( "Invalid sipX user field: " + field );
            }
            return property;
        };
        if( !Number.isSafeInteger( user.id ) || Number( user.id ) < 1 ) {
            throw new Error( "sipX user JSON is missing numeric ID" );
        }
        this.id.setValue( user.userName );
        this.sipxId.setValue( String( user.id ) );
        this.authId.setValue( user.userName );
        this.firstName.setValue( text( "firstName" ) );
        this.lastName.setValue( text( "lastName" ) );
        this.sipPassword.setValue( text( "sipPassword" ) );
        this.pin.setValue( text( "pintoken" ) );
        this.voicemailPin.setValue( text( "voicemailPin" ) );
        this.branchName.setValue( text( "branchName" ) );
        if( user.notified != null && typeof user.notified !== "boolean" ) {
            throw new Error( "Invalid sipX user field: notified" );
        }
        this.notified.setValue( user.notified ?? undefined );
        const profile = this.userProfile.subdocument()!;
        profile.fromProfileJson( user.userProfile );
        this.email.setValue( profile.emailAddress.value() );
        if( user.permissions != null &&
            (!Array.isArray( user.permissions ) || !user.permissions.every( permission => typeof permission === "string" )) ) {
            throw new Error( "Invalid sipX user permissions" );
        }
        this.permissions.setValue( user.permissions ?? undefined );
        if( user.aliases != null ) {
            if( !Array.isArray( user.aliases ) || !user.aliases.every( alias => typeof alias === "string" ) ) {
                throw new Error( "Invalid sipX user aliases" );
            }
            this.aliases.setValue( user.aliases );
        } else {
            this.aliases.setValue( undefined );
        }
        if( user.groups != null ) {
            if( !Array.isArray( user.groups ) ) {
                throw new Error( "Invalid sipX user groups" );
            }
            const groupCollection = this.databaseFactory().collectionDatabaseFromDocumentName( SipxGroupDocumentName );
            if( groupCollection == null ) {
                throw new Error( "sipX group collection is not configured" );
            }
            const handles = new Map<string, ReferenceHandle<SipxGroup>>();
            for( const group of user.groups ) {
                if( group == null || typeof group !== "object" ||
                    !Number.isSafeInteger( group.id ) || group.id < 1 || typeof group.name !== "string" ) {
                    throw new Error( "Invalid sipX user group" );
                }
                const uri = this.databaseFactory().uriFromCollectionName(
                    groupCollection.collectionName(), String( group.id )
                );
                handles.set( uri, new ReferenceHandle<SipxGroup>( {
                    path: uri, uri, title: group.name, documentReference: { path: uri, uri, title: group.name }
                } ) );
            }
            this.groups.setDocuments( handles );
        } else {
            this.groups.setDocuments( new Map() );
        }
        this.rememberEmailValues();
    }

    override async toJson(): Promise<string> {
        this.synchronizeEmail();
        const userName = this.id.value();
        if( userName == null || !SipxUserImpl.isValidSipxUserId( userName ) ) {
            throw new Error( "Valid sipX user ID is required" );
        }
        const groups = Array.from( this.groups.referenceHandles().values(), handle => {
            const reference: unknown = handle.documentReference;
            const referenceTitle = reference != null && typeof reference === "object" &&
                "title" in reference && typeof reference.title === "string" ? reference.title : undefined;
            const groupName = handle.referenceHandleTitle ?? referenceTitle;
            if( groupName == null ) {
                throw new Error( "sipX group name is required" );
            }
            return { name: groupName };
        } );
        const profile = this.userProfile.subdocument()?.toProfileJson() ?? {};
        return JSON.stringify( {
            userName,
            firstName: this.firstName.value(),
            lastName: this.lastName.value(),
            pintoken: this.pin.value(),
            sipPassword: this.sipPassword.value(),
            branchName: this.branchName.value(),
            notified: this.notified.value(),
            aliases: this.aliases.values(),
            groups,
            userProfile: Object.values( profile ).some( value => value != null ) ? profile : undefined
        } );
    }

    fromXml( xml: string ): void {
        const userName = this.extractXmlTag( xml, "userName" ) ?? this.extractXmlTag( xml, "id" ) ?? "";
        const firstName = this.extractXmlTag( xml, "firstName" ) ?? "";
        const lastName = this.extractXmlTag( xml, "lastName" ) ?? "";
        const emailAddress = this.extractXmlTag( xml, "emailAddress" ) ?? "";
        const pin = this.extractXmlTag( xml, "pin" ) ?? "";
        const sipPassword = this.extractXmlTag( xml, "sipPassword" ) ?? "";
        const groupBlocks = this.extractXmlBlocks( xml, "group" );
        const aliases = this.extractXmlTags( xml, "alias", "alias" );

        const groupHandles = new Map<string, ReferenceHandle<SipxGroup>>();
        const groupCollection = this.databaseFactory()
            .collectionDatabaseFromDocumentName( SipxGroupDocumentName ) as CollectionDatabase<SipxGroup> | undefined;

        for( const groupBlock of groupBlocks ) {
            if( groupCollection == null ) {
                continue;
            }

            const group = new AbstractSipxGroup(
                groupCollection,
                this.databaseFactory().uriFromCollectionName(
                    groupCollection.collectionName()!,
                    this.extractXmlTag( groupBlock, "id" ) ?? this.extractXmlTag( groupBlock, "name" )!
                )
            );

            group.fromXml( groupBlock );

            const handle = group.referenceHandle() as ReferenceHandle<SipxGroup>;
            groupHandles.set( handle.uri, handle );
        }

        const sipxId = this.extractXmlTag( xml, "id" );
        if( sipxId != null && sipxId.length > 0 ) {
            this.sipxId.setValue( sipxId );
        }

        this.id.setValue( userName );
        this.authId.setValue( userName );
        this.firstName.setValue( firstName );
        this.lastName.setValue( lastName );
        this.email.setValue( emailAddress );
        this.pin.setValue( pin );
        this.sipPassword.setValue( sipPassword );
        this.voicemailPin.setValue( undefined );
        this.branchName.setValue( undefined );
        this.notified.setValue( undefined );
        this.userProfile.subdocument()!.fromProfileJson( undefined );
        this.groups.setDocuments( groupHandles );
        this.aliases.setValue( aliases );
        this.permissions.setValue( undefined );
        this.rememberEmailValues();
    }

    toXml(): string {
        const userName = this.id.value() ?? this.authId.value() ?? "";
        const firstName = this.firstName.value() ?? "";
        const lastName = this.lastName.value() ?? "";
        const emailAddress = this.email.value() ?? "";
        const pin = this.pin.value() ?? "";
        const sipPassword = this.sipPassword.value() ?? "";

        const groupHandles = this.groups.referenceHandles();
        const groupsXml = groupHandles.size > 0
            ? "<groups>" + Array.from( groupHandles.values(), handle => {
                const group = handle.databaseDocument as SipxGroup | undefined;
                const id = group?.id.value()
                    ?? this.databaseFactory().documentId( handle.uri )
                    ?? "";
                const name = group?.name.value()
                    ?? handle.referenceHandleTitle
                    ?? "";
                return "<group><id>" + id + "</id><name>" + name + "</name></group>";
            }).join( "" ) + "</groups>"
            : "";

        const aliasesArray = this.aliases.values() ?? [];
        const aliasesXml = aliasesArray.length > 0
            ? "<aliases>" + aliasesArray.map( a => "<alias><alias>" + a + "</alias></alias>" ).join( "" ) + "</aliases>"
            : "";

        return "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n"
            + "<user>\n"
            + "  <userName>" + userName + "</userName>\n"
            + "  <firstName>" + firstName + "</firstName>\n"
            + "  <lastName>" + lastName + "</lastName>\n"
            + "  <emailAddress>" + emailAddress + "</emailAddress>\n"
            + "  <pin>" + pin + "</pin>\n"
            + "  <sipPassword>" + sipPassword + "</sipPassword>\n"
            + "  " + groupsXml + "\n"
            + "  " + aliasesXml + "\n"
            + "</user>";
    }

    private extractXmlTag( xml: string, tag: string ): string | undefined {
        const match = xml.match( new RegExp( "<" + tag + ">(.*?)</" + tag + ">", "s" ) );
        return match ? match[1].trim() : undefined;
    }

    private rememberEmailValues(): void {
        this.lastEmail = this.email.value();
        this.lastProfileEmail = this.userProfile.subdocument()?.emailAddress.value();
    }

    private synchronizeEmail(): void {
        const profileEmail = this.userProfile.subdocument()!.emailAddress;
        const emailValue = this.email.value();
        const profileEmailValue = profileEmail.value();
        const emailChanged = emailValue !== this.lastEmail;
        const profileEmailChanged = profileEmailValue !== this.lastProfileEmail;
        if( emailValue !== profileEmailValue ) {
            if( emailChanged && profileEmailChanged ) {
                throw new Error( "Conflicting sipX user email changes" );
            }
            if( emailChanged || (!profileEmailChanged && profileEmailValue == null) ) {
                profileEmail.setValue( emailValue );
            } else {
                this.email.setValue( profileEmailValue );
            }
        }
        this.rememberEmailValues();
    }

    private lastEmail?: string;
    private lastProfileEmail?: string;

    private extractXmlBlocks( xml: string, tag: string ): string[] {

        const regex = new RegExp( "<" + tag + ">[\\s\\S]*?</" + tag + ">", "g" );
        return xml.match( regex ) ?? [];
    }

    private extractXmlTags( xml: string, containerTag: string, valueTag: string ): string[] {
        const regex = new RegExp( "<" + containerTag + ">[\\s\\S]*?</" + containerTag + ">", "g" );
        const matches = xml.match( regex ) ?? [];
        const results: string[] = [];

        for( const block of matches ) {
            const val = this.extractXmlTag( block, valueTag );
            if( val != null ) {
                results.push( val );
            }
        }

        return results;
    }

}
