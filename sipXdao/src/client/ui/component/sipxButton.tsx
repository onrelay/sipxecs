import type { ButtonHTMLAttributes, ReactNode } from "react";

export type SipxButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
    children: ReactNode;
};

export function SipxButton( props: SipxButtonProps ) {
    return <button {...props}>{props.children}</button>;
}
