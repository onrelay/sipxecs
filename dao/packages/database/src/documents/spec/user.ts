import { Language } from "@dao/common";
import { DefinitionProperty } from "../../properties/spec/definitionProperty";
import { CountryProperty } from "../../properties/spec/countryProperty";
import { TextProperty } from "../../properties/spec/textProperty";
import { AuthorizedEntity } from "./authorizedEntity";
import { PhoneNumberProperty } from "../../properties/spec/phoneNumberProperty";
import { DateProperty } from "../../properties/spec/dateProperty";

export const UserDocumentName = "user";

export interface User extends AuthorizedEntity {

    readonly country : CountryProperty;

    readonly language : DefinitionProperty<Language>;

    readonly email : TextProperty;
    
    readonly phoneNumber : PhoneNumberProperty;

    readonly firstName : TextProperty;

    readonly lastName : TextProperty;

    readonly dateOfBirth : DateProperty;
}
