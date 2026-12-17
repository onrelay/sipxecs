export const LogRepresentation = Symbol( "logRepresentation" );

export interface LogRepresentable {
    [LogRepresentation]() : string;
}
