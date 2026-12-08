import { DatabaseDocument } from "../../core/spec/databaseDocument";
import { TextProperty } from "../../properties/spec/textProperty";

export const SettingDocumentName = "setting";

export interface Setting extends DatabaseDocument {

    readonly key : TextProperty;

    readonly value : TextProperty;
}
