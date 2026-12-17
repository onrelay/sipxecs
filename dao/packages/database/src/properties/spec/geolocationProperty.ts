import { DataProperty } from "./dataProperty";
import { PropertyDescriptor } from "../../core/spec/propertyDescriptor";
import { Geolocation } from "../../core/types/geolocation";

export interface GeolocationProperty extends DataProperty<Geolocation> {

    geolocation() : Geolocation | undefined,

    setGeolocation( value : Geolocation | undefined ) : void,
}

export interface GeolocationPropertyDescriptor extends PropertyDescriptor<GeolocationProperty>  { 

}
