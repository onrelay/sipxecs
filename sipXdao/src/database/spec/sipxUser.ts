import { ReferencesProperty, TextProperty, TextsProperty, User, XmlObject } from "@dao/database";
import { SipxGroup } from "./sipxGroup";

export const SipxUserDocumentName = "sipxUser";

export interface SipxUser extends User, XmlObject {

    readonly userName : TextProperty;

    readonly pin : TextProperty;

    readonly sipPassword : TextProperty;

    readonly groups : ReferencesProperty<SipxGroup>;

    readonly aliases : TextsProperty;
}

