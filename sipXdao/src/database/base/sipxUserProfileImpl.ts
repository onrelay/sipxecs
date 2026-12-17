import {
    BooleanPropertyImpl, DatabaseObject, GenericDatabaseSubdocument, NumberPropertyImpl,
    SubdocumentPropertyImpl, TextPropertyImpl, TextsPropertyImpl
} from "@dao/database";
import { SipxUserAddress, SipxUserProfile } from "../spec/sipxUserProfile";

const addressFields = ["country", "street", "city", "zip", "officeDesignation", "state"] as const;
const profileTextFields = [
    "userName", "authAccountName", "firstName", "lastName", "jobTitle", "jobDept", "companyName",
    "assistantName", "location", "cellPhoneNumber", "homePhoneNumber", "assistantPhoneNumber", "faxNumber",
    "didNumber", "imId", "imDisplayName", "alternateImId", "emailAddress", "alternateEmailAddress",
    "emailAddressAliases", "branchName", "manager", "salutation", "employeeId", "twiterName",
    "linkedinName", "facebookName", "xingName", "avatar", "extAvatar", "custom1", "custom2", "custom3",
    "userId", "salutationId"
] as const;
const profileBooleanFields = ["useBranchAddress", "useExtAvatar", "enabled", "ldapManaged"] as const;
const profileNumberFields = ["timestamp", "lastImportedDate", "disabledDate", "extAvatarSyncDate"] as const;
const profileAddressFields = ["homeAddress", "officeAddress", "branchAddress"] as const;

function objectValue( value: unknown, name: string ): Record<string, unknown> {
    if( value == null ) {
        return {};
    }
    if( typeof value !== "object" || Array.isArray( value ) ) {
        throw new Error( "Invalid sipX user field: " + name );
    }
    return value as Record<string, unknown>;
}

export class SipxUserAddressImpl extends GenericDatabaseSubdocument implements SipxUserAddress {
    constructor( parent: DatabaseObject, key: string ) {
        super( key, parent, key );
    }
    readonly country = new TextPropertyImpl( this );
    readonly street = new TextPropertyImpl( this );
    readonly city = new TextPropertyImpl( this );
    readonly zip = new TextPropertyImpl( this );
    readonly officeDesignation = new TextPropertyImpl( this );
    readonly state = new TextPropertyImpl( this );
}

export class SipxUserProfileImpl extends GenericDatabaseSubdocument implements SipxUserProfile {
    constructor( parent: DatabaseObject ) {
        super( "userProfile", parent, "userProfile" );
    }
    readonly userName = new TextPropertyImpl( this );
    readonly authAccountName = new TextPropertyImpl( this );
    readonly firstName = new TextPropertyImpl( this );
    readonly lastName = new TextPropertyImpl( this );
    readonly jobTitle = new TextPropertyImpl( this );
    readonly jobDept = new TextPropertyImpl( this );
    readonly companyName = new TextPropertyImpl( this );
    readonly assistantName = new TextPropertyImpl( this );
    readonly location = new TextPropertyImpl( this );
    readonly homeAddress = new SubdocumentPropertyImpl( this, () => new SipxUserAddressImpl( this, "homeAddress" ) );
    readonly officeAddress = new SubdocumentPropertyImpl( this, () => new SipxUserAddressImpl( this, "officeAddress" ) );
    readonly branchAddress = new SubdocumentPropertyImpl( this, () => new SipxUserAddressImpl( this, "branchAddress" ) );
    readonly cellPhoneNumber = new TextPropertyImpl( this );
    readonly homePhoneNumber = new TextPropertyImpl( this );
    readonly assistantPhoneNumber = new TextPropertyImpl( this );
    readonly faxNumber = new TextPropertyImpl( this );
    readonly didNumber = new TextPropertyImpl( this );
    readonly imId = new TextPropertyImpl( this );
    readonly imDisplayName = new TextPropertyImpl( this );
    readonly alternateImId = new TextPropertyImpl( this );
    readonly emailAddress = new TextPropertyImpl( this );
    readonly alternateEmailAddress = new TextPropertyImpl( this );
    readonly emailAddressAliasesSet = new TextsPropertyImpl( this );
    readonly emailAddressAliases = new TextPropertyImpl( this );
    readonly useBranchAddress = new BooleanPropertyImpl( this );
    readonly branchName = new TextPropertyImpl( this );
    readonly manager = new TextPropertyImpl( this );
    readonly salutation = new TextPropertyImpl( this );
    readonly employeeId = new TextPropertyImpl( this );
    readonly twiterName = new TextPropertyImpl( this );
    readonly linkedinName = new TextPropertyImpl( this );
    readonly facebookName = new TextPropertyImpl( this );
    readonly xingName = new TextPropertyImpl( this );
    readonly timestamp = new NumberPropertyImpl( this );
    readonly avatar = new TextPropertyImpl( this );
    readonly extAvatar = new TextPropertyImpl( this );
    readonly useExtAvatar = new BooleanPropertyImpl( this );
    readonly enabled = new BooleanPropertyImpl( this );
    readonly ldapManaged = new BooleanPropertyImpl( this );
    readonly lastImportedDate = new NumberPropertyImpl( this );
    readonly disabledDate = new NumberPropertyImpl( this );
    readonly extAvatarSyncDate = new NumberPropertyImpl( this );
    readonly custom1 = new TextPropertyImpl( this );
    readonly custom2 = new TextPropertyImpl( this );
    readonly custom3 = new TextPropertyImpl( this );
    readonly userId = new TextPropertyImpl( this );
    readonly salutationId = new TextPropertyImpl( this );

    fromProfileJson( value: unknown ): void {
        const profile = objectValue( value, "userProfile" );
        for( const field of profileTextFields ) {
            const fieldValue = profile[field];
            if( fieldValue != null && typeof fieldValue !== "string" ) {
                throw new Error( "Invalid sipX user profile field: " + field );
            }
        }
        for( const field of profileBooleanFields ) {
            const fieldValue = profile[field];
            if( fieldValue != null && typeof fieldValue !== "boolean" ) {
                throw new Error( "Invalid sipX user profile field: " + field );
            }
        }
        for( const field of profileNumberFields ) {
            const fieldValue = profile[field];
            const numberValue = typeof fieldValue === "string" ? Date.parse( fieldValue ) : fieldValue;
            if( numberValue != null && (typeof numberValue !== "number" || !Number.isFinite( numberValue )) ) {
                throw new Error( "Invalid sipX user profile field: " + field );
            }
        }
        const aliases = profile.emailAddressAliasesSet;
        if( aliases != null && (!Array.isArray( aliases ) || !aliases.every( alias => typeof alias === "string" )) ) {
            throw new Error( "Invalid sipX user profile field: emailAddressAliasesSet" );
        }
        for( const field of profileAddressFields ) {
            const address = objectValue( profile[field], field );
            for( const addressField of addressFields ) {
                const fieldValue = address[addressField];
                if( fieldValue != null && typeof fieldValue !== "string" ) {
                    throw new Error( "Invalid sipX user address field: " + addressField );
                }
            }
        }
        for( const field of profileTextFields ) {
            const fieldValue = profile[field];
            this[field].setValue( typeof fieldValue === "string" ? fieldValue : undefined );
        }
        for( const field of profileBooleanFields ) {
            const fieldValue = profile[field];
            this[field].setValue( typeof fieldValue === "boolean" ? fieldValue : undefined );
        }
        for( const field of profileNumberFields ) {
            const fieldValue = profile[field];
            this[field].setValue( typeof fieldValue === "string" ? Date.parse( fieldValue ) :
                typeof fieldValue === "number" ? fieldValue : undefined );
        }
        this.emailAddressAliasesSet.setValue( Array.isArray( aliases ) ? aliases : undefined );
        for( const field of profileAddressFields ) {
            const address = objectValue( profile[field], field );
            const addressDocument = this[field].subdocument()!;
            for( const addressField of addressFields ) {
                const fieldValue = address[addressField];
                addressDocument[addressField].setValue( typeof fieldValue === "string" ? fieldValue : undefined );
            }
        }
    }

    toProfileJson(): Record<string, unknown> {
        const result: Record<string, unknown> = {};
        for( const field of [...profileTextFields, ...profileBooleanFields, ...profileNumberFields] ) {
            result[field] = this[field].value();
        }
        result.emailAddressAliasesSet = this.emailAddressAliasesSet.values();
        for( const field of profileAddressFields ) {
            const address = this[field].subdocument();
            if( address != null ) {
                const addressResult: Record<string, unknown> = {};
                for( const addressField of addressFields ) {
                    addressResult[addressField] = address[addressField].value();
                }
                if( Object.values( addressResult ).some( value => value != null ) ) {
                    result[field] = addressResult;
                }
            }
        }
        return result;
    }
}
