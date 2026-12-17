import { BooleanProperty, DatabaseSubdocument, NumberProperty, SubdocumentProperty, TextProperty, TextsProperty } from "@dao/database";

export interface SipxUserAddress extends DatabaseSubdocument {
    readonly country: TextProperty;
    readonly street: TextProperty;
    readonly city: TextProperty;
    readonly zip: TextProperty;
    readonly officeDesignation: TextProperty;
    readonly state: TextProperty;
}

export interface SipxUserProfile extends DatabaseSubdocument {
    readonly userName: TextProperty;
    readonly authAccountName: TextProperty;
    readonly firstName: TextProperty;
    readonly lastName: TextProperty;
    readonly jobTitle: TextProperty;
    readonly jobDept: TextProperty;
    readonly companyName: TextProperty;
    readonly assistantName: TextProperty;
    readonly location: TextProperty;
    readonly homeAddress: SubdocumentProperty<SipxUserAddress>;
    readonly officeAddress: SubdocumentProperty<SipxUserAddress>;
    readonly branchAddress: SubdocumentProperty<SipxUserAddress>;
    readonly cellPhoneNumber: TextProperty;
    readonly homePhoneNumber: TextProperty;
    readonly assistantPhoneNumber: TextProperty;
    readonly faxNumber: TextProperty;
    readonly didNumber: TextProperty;
    readonly imId: TextProperty;
    readonly imDisplayName: TextProperty;
    readonly alternateImId: TextProperty;
    readonly emailAddress: TextProperty;
    readonly alternateEmailAddress: TextProperty;
    readonly emailAddressAliasesSet: TextsProperty;
    readonly emailAddressAliases: TextProperty;
    readonly useBranchAddress: BooleanProperty;
    readonly branchName: TextProperty;
    readonly manager: TextProperty;
    readonly salutation: TextProperty;
    readonly employeeId: TextProperty;
    readonly twiterName: TextProperty;
    readonly linkedinName: TextProperty;
    readonly facebookName: TextProperty;
    readonly xingName: TextProperty;
    readonly timestamp: NumberProperty;
    readonly avatar: TextProperty;
    readonly extAvatar: TextProperty;
    readonly useExtAvatar: BooleanProperty;
    readonly enabled: BooleanProperty;
    readonly ldapManaged: BooleanProperty;
    readonly lastImportedDate: NumberProperty;
    readonly disabledDate: NumberProperty;
    readonly extAvatarSyncDate: NumberProperty;
    readonly custom1: TextProperty;
    readonly custom2: TextProperty;
    readonly custom3: TextProperty;
    readonly userId: TextProperty;
    readonly salutationId: TextProperty;
}
