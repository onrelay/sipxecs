import type { ChangeEvent, HTMLInputTypeAttribute } from "react";

export type SipxTextFieldProps = {
    label: string;
    value: string;
    onChange: ( value: string ) => void;
    type?: HTMLInputTypeAttribute;
    name?: string;
    autoComplete?: string;
    disabled?: boolean;
    className?: string;
};

export function SipxTextField( props: SipxTextFieldProps ) {
    const handleChange = ( event: ChangeEvent<HTMLInputElement> ): void => {
        props.onChange( event.target.value );
    };

    return <label className={props.className}>
        <span>{props.label}</span>
        <input
            name={props.name}
            type={props.type ?? "text"}
            value={props.value}
            onChange={handleChange}
            autoComplete={props.autoComplete}
            disabled={props.disabled}
        />
    </label>;
}
