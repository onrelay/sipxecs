export const TransferTypes = {
    Consult: "consult",
    Direct: "direct"
} as const

export type TransferType = (typeof TransferTypes)[keyof typeof TransferTypes];
