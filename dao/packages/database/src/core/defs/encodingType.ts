export const EncodingTypeName = "encodingType";

export const EncodingTypes = {
    Xml: "xml",
    Json: "json",
    Text: "text"
} as const;

export type EncodingType = (typeof EncodingTypes)[keyof typeof EncodingTypes];
