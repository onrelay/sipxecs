export const HttpOperationName = "httpOperation";

export const HttpOperations = {

    Get       : "GET",

    Post      : "POST",

    Put       : "PUT",

    Delete    : "DELETE",

    Update    : "UPDATE"

} as const

export type HttpOperation = (typeof HttpOperations)[keyof typeof HttpOperations]; 


