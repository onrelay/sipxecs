export interface XmlObject {

    fromXml( xml: string ): void;

    toXml(): string;
}
