import { FormEvent, useState } from "react";
import { translate } from "@dao/common";
import { SipxButton } from "../component/sipxButton";
import { SipxTextField } from "../component/sipxTextField";

export type SipxLoginDialogProps = {
    open: boolean;
    title?: string;
    secondFactor?: boolean;
    error?: string;
    busy?: boolean;
    onCredentials: ( login: string, password: string ) => void;
    onSecondFactor: ( pin: string ) => void;
    onClose: () => void;
};

export function SipxLoginDialog( props: SipxLoginDialogProps ) {
    const [login, setLogin] = useState( "" );
    const [password, setPassword] = useState( "" );
    const [pin, setPin] = useState( "" );

    if( !props.open ) {
        return null;
    }

    const submit = ( event: FormEvent ): void => {
        event.preventDefault();

        if( props.secondFactor ) {
            props.onSecondFactor( pin );
        }
        else {
            props.onCredentials( login, password );
        }
    };

    return <dialog id="loginFormSectionBox" className="sipx-login-dialog" aria-labelledby="login-title" open>
        <div id="login-form">
        <div id="login-logo" role="img" aria-label="sipX" />
        <h2 id="login-title">{props.title ?? translate( "login.signIn", "sipx" )}</h2>
        <form onSubmit={submit}>

            {props.secondFactor
                ? <SipxTextField label={translate( "login.verificationCode", "sipx" ) ?? ""} value={pin} onChange={setPin} autoComplete="one-time-code" disabled={props.busy} />
                : <>
                    <SipxTextField label={translate( "login.usernameOrEmail", "sipx" ) ?? ""} value={login} onChange={setLogin} autoComplete="username" disabled={props.busy} />
                    <SipxTextField label={translate( "login.password", "sipx" ) ?? ""} value={password} onChange={setPassword} type="password" autoComplete="current-password" disabled={props.busy} />
                </>
            }

            {props.error != null && <p role="alert">{props.error}</p>}

            <div className="sipx-login-actions">
                <SipxButton type="submit" disabled={props.busy}>{translate( props.secondFactor ? "login.verify" : "login.signIn", "sipx" )}</SipxButton>
                <SipxButton type="button" onClick={props.onClose} disabled={props.busy}>{translate( "cancel" )}</SipxButton>
            </div>
        </form>
        </div>
    </dialog>;
}
