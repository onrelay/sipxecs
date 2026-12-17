export const AuthorizationTypeName = "authorizationType";

export const AuthorizationTypes = {

    None : "none", // grants no operations

    All : "all", // includes every operation

    List : "list",

    Create : "create",

    Read : "read",

    Update : "update",

    Delete : "delete",

    Write : "write" // includes Create, Update, Delete

} as const

export type AuthorizationType = (typeof AuthorizationTypes)[keyof typeof AuthorizationTypes];
