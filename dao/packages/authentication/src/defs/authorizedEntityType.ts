
export const AuthorizedEntityTypes = {

    Administrator     : "administrator",

    User              : "user",

    Device            : "device",

    Service           : "service"

} as const

export type AuthorizedEntityType = (typeof AuthorizedEntityTypes)[keyof typeof AuthorizedEntityTypes];



