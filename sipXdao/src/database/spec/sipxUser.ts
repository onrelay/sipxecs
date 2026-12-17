import { BooleanProperty, ReferencesProperty, SubdocumentProperty, TextProperty, TextsProperty, User } from "@dao/database";
import { SipxGroup } from "./sipxGroup";
import { SipxUserProfile } from "./sipxUserProfile";

export const SipxUserDocumentName = "sipxUser";

export interface SipxUser extends User {

    readonly sipxId : TextProperty;

    readonly pin : TextProperty;

    readonly sipPassword : TextProperty;

    readonly voicemailPin : TextProperty;

    readonly branchName : TextProperty;

    readonly notified : BooleanProperty;

    readonly userProfile : SubdocumentProperty<SipxUserProfile>;

    readonly groups : ReferencesProperty<SipxGroup>;

    readonly aliases : TextsProperty;

    readonly permissions : TextsProperty;
}
