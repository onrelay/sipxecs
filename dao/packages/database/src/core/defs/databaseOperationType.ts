
export const DatabaseOperationTypes = {

    List :        "list",

    Create :     "create",

    Read :       "read",

    Update :     "update",

    Delete :      "delete"

} as const

export const DatabaseAccessTypes = DatabaseOperationTypes;

export type DatabaseOperationType = (typeof DatabaseOperationTypes)[keyof typeof DatabaseOperationTypes];

export type DatabaseAccessType = DatabaseOperationType;


