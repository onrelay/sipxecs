export { ClientFirestoreDatabaseManager } from "./database/backends/firestore/clientFirestoreDatabaseManager";
export { ClientRestDatabaseManager } from "./database/backends/rest/clientRestDatabaseManager";
export { AbstractClientRestAdapter } from "./rest/abstractClientRestAdapter";
export { AbstractClientRestDatabaseAdapter } from "./database/backends/rest/abstractClientRestDatabaseAdapter";
export { ClientRestAuthenticationAdapter } from "./authentication/backends/rest/clientRestAuthenticationAdapter";

export { AbstractPersistentState } from "./persistentState/base/abstractPersistentState";
export { PersistentState } from "./persistentState/spec/persistentState";
export { default as CookiesPersistentState } from "./persistentState/impl/cookiesPersistentState";
export { default as LocalStoragePersistentState } from "./persistentState/impl/localStoragePersistentState";

