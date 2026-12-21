import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import '../../../../sipXconfig/web/src/org/sipfoundry/sipxconfig/site/skin/sipxecs.css';
import './styles.css';
import { Target, Targets } from '@dao/common';
import { SipxAppClientApplication } from './application/sipxAppClientApplication';

const target = ( import.meta.env.VITE_TARGET ?? Targets.Production ) as Target;
const sipxAppClientApplication = new SipxAppClientApplication( target, window.location.origin + "/sipxapp" );

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Missing root element');
}

createRoot(rootElement).render(
  <React.StrictMode>
    <App application={sipxAppClientApplication} />
  </React.StrictMode>
);
