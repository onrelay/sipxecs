
export const AuthenticationMethods = {

    Open    : "open",

    Basic   : "basic",

    MagicLink: "magicLink",

    MultiFactor : "multiFactor",

    EmailSecondFactor : "emailSecondFactor",

    SmsSecondFactor : "smsSecondFactor",

    AppSecondFactor : "appSecondFactor",

    Certificate  : "certificate",

    Token : "token"

} as const

export type AuthenticationMethod = (typeof AuthenticationMethods)[keyof typeof AuthenticationMethods]; 




