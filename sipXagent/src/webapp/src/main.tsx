import React from "react";
import ReactDOM from "react-dom/client";
import "./styles.css";

function App() {
    return (
        <div className="sipxagent-shell component">
            <aside className="sipxagent-sidebar">
                <h1>Agents</h1>
                <button type="button" className="sipxagent-new small-button">New agent</button>
                <div className="sipxagent-empty">No agents configured</div>
            </aside>
            <main className="sipxagent-chat">
                <div className="sipxagent-chat-header">sipXagent</div>
                <div className="sipxagent-chat-body">
                    <p>Select an agent or start a new conversation.</p>
                </div>
                <form className="sipxagent-composer">
                    <input type="text" aria-label="Message" placeholder="What would you like to do?" disabled />
                    <button type="submit" disabled>Send</button>
                </form>
            </main>
        </div>
    );
}

const root = document.getElementById("sipxagent-root");

if( root != null ) {
    ReactDOM.createRoot( root ).render(
        <React.StrictMode>
            <App />
        </React.StrictMode>
    );
}
