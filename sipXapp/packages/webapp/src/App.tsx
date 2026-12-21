import { useEffect, useState, useSyncExternalStore } from "react";
import { translate } from "@dao/common";
import { Login, LoadAuthorizedEntityController, SipxClientApplication } from "@sipxdao";
import { Profile } from "./profile";

export function App( { application }: { application: SipxClientApplication } ) {
  const [started, setStarted] = useState( false );
  const [startupError, setStartupError] = useState( false );
  const authorizedEntity = useSyncExternalStore(
    application.subscribeToAuthorizedEntity,
    application.authorizedEntity,
    application.authorizedEntity
  );
  const authentication = application.authentication();

  useEffect( () => {
    let cancelled = false;

    async function startApplication(): Promise<void> {
      try {
        await application.start();
        if( !cancelled ) {
          setStarted( true );
        }
      } catch( error ) {
        console.error( "Unable to start sipXapp", error );
        if( !cancelled ) setStartupError( true );
      }
    }

    void startApplication();
    return () => { cancelled = true; };
  }, [application] );

  return <main className="shell">
    {startupError ? <p role="alert">{translate( "startupFailed", "sipxapp" )}</p>
      : !started ? <p role="status">{translate( "starting", "sipxapp" )}</p>
      : authentication == null ? <Login sessionId={application.sessionId} />
      : authorizedEntity != null ? <Profile user={authorizedEntity} />
      : <LoadAuthorizedEntityController application={application} authentication={authentication} />}
  </main>;
}
