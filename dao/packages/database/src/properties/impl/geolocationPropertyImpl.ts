import { DatabaseObject } from "../../core/spec/databaseObject";
import { GeolocationProperty } from "../spec/geolocationProperty";
import { Geolocation } from "../../core/types/geolocation";
import { PropertyTypes } from "../../core/defs/propertyType";
import { DataPropertyImpl } from "./dataPropertyImpl";

export class GeolocationPropertyImpl
    extends DataPropertyImpl<Geolocation> implements GeolocationProperty{

    constructor( parent : DatabaseObject ) {
        super( parent, PropertyTypes.Geolocation ); 
    }

    geolocation() : Geolocation | undefined {
        return this.value();
    }

    setGeolocation( geolocation : Geolocation | undefined ): void {
        this.setValue( geolocation );
    }

}