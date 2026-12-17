
export const DatabaseOperationTypes = {

    List :        "list",

    Create :     "create",

    Read :       "read",

    Update :     "update",

    Delete :      "delete"

} as const

export type DatabaseOperationType = (typeof DatabaseOperationTypes)[keyof typeof DatabaseOperationTypes];

