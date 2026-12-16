import { ReferencesProperty, TextProperty, TextsProperty, User } from "@dao/database";
import { SipxGroup } from "./sipxGroup";

export const SipxUserDocumentName = "sipxUser";

export interface SipxUser extends User {

    readonly sipxId : TextProperty;

    readonly pin : TextProperty;

    readonly sipPassword : TextProperty;

    readonly groups : ReferencesProperty<SipxGroup>;

    readonly aliases : TextsProperty;
}
