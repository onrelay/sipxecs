export const CallDirections = {

    Incoming: "incoming",

    Outgoing: "outgoing"
} as const

export type CallDirection = (typeof CallDirections)[keyof typeof CallDirections];
