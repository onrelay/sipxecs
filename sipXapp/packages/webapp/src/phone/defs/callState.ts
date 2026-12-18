export const CallStates = {
    Start: "Start",
    Idle: "Idle",
    Dialing: "Dialing",
    Alerting: "Alerting",
    Ringing: "Ringing",
    Answering: "Answering",
    Connected: "Connected",
    Held: "Held",
    Transferring: "Transferring",
    Transferred: "Transferred",
    Disconnected: "Disconnected",
    Finish: "Finish"
} as const

export type CallState = (typeof CallStates)[keyof typeof CallStates];
