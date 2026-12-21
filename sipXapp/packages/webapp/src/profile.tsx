import { translate } from "@dao/common";
import type { SipxUser } from "@sipxdao";

export function Profile( { user }: { user: SipxUser } ) {

    return (
        <section className="user-view">
            <h1>{translate( "profile.title", "sipxapp" )}</h1>
            <dl className="user-details">
                <dt>{translate( "profile.username", "sipxapp" )}</dt><dd>{user.id.value() || "-"}</dd>
                <dt>{translate( "profile.firstName", "sipxapp" )}</dt><dd>{user.firstName.value() || "-"}</dd>
                <dt>{translate( "profile.lastName", "sipxapp" )}</dt><dd>{user.lastName.value() || "-"}</dd>
                <dt>{translate( "profile.email", "sipxapp" )}</dt><dd>{user.email.value() || "-"}</dd>
            </dl>
        </section>
    );
}