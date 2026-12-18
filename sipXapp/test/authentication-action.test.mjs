import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { Readable } from "node:stream";

const require = createRequire( new URL( "../packages/webapp/package.json", import.meta.url ) );
const { createServer } = require( "vite" );
const repositoryRoot = fileURLToPath( new URL( "../../", import.meta.url ) );
const source = path => repositoryRoot + path;
let server;
let common;
let authentication;
let client;
let basicLogin;
let sessionManager;
let database;
let sipxApplication;
let sipxRestDatabase;
let sipxUser;
let sipxConfiguration;
let sipxServerConfiguration;
let sipxServerDatabaseService;
let sipxClientDatabaseService;
let restDatabaseAdapter;
let restAuthenticationAdapter;
let routeRequest;
let createDocumentRecordAction;
let readDocumentRecordAction;
let updateDocumentRecordAction;
let deleteDocumentRecordAction;
let documentRecordsAction;
let clientDatabaseAdapter;
let sipxAuthenticate;
let loadAuthorizedEntity;
const context = {
    configuration: {
        config: ( section, key ) => {
            if( section === "authentication" && key === "authenticationMethod" ) {
                return "basic";
            }
            return undefined;
        }
    }
};

before( async () => {
    server = await createServer( {
        configFile: false,
        root: repositoryRoot,
        appType: "custom",
        logLevel: "silent",
        server: { middlewareMode: true },
        resolve: {
            alias: [{
                find: /^@dao\/(.+)$/,
                replacement: source( "dao/packages/$1/src/index.ts" )
            }]
        },
        ssr: { noExternal: [/^@dao\//] }
    } );
    common = await server.ssrLoadModule( source( "dao/packages/common/src/index.ts" ) );
    authentication = await server.ssrLoadModule( source( "dao/packages/authentication/src/index.ts" ) );
    client = await server.ssrLoadModule( source( "sipXdao/src/client/authentication/sipxClientAuthenticationService.ts" ) );
    basicLogin = await server.ssrLoadModule( source( "sipXdao/src/client/authentication/action/basicLogin.ts" ) );
    sessionManager = await server.ssrLoadModule( source( "dao/packages/server/src/session/impl/genericSessionManager.ts" ) );
    database = await server.ssrLoadModule( source( "dao/packages/database/src/index.ts" ) );
    sipxApplication = await server.ssrLoadModule( source( "sipXdao/src/application/abstractSipxApplication.ts" ) );
    sipxRestDatabase = await server.ssrLoadModule( source( "sipXdao/src/database/backends/rest/sipxRestDatabaseManager.ts" ) );
    sipxUser = await server.ssrLoadModule( source( "sipXdao/src/database/base/sipxUserImpl.ts" ) );
    sipxConfiguration = await server.ssrLoadModule( source( "sipXdao/src/configuration/sipxConfigurationManager.ts" ) );
    sipxServerConfiguration = await server.ssrLoadModule( source( "sipXdao/src/server/configuration/sipxServerConfigurationManager.ts" ) );
    sipxServerDatabaseService = await server.ssrLoadModule( source( "sipXdao/src/server/database/sipxServerDatabaseService.ts" ) );
    sipxClientDatabaseService = await server.ssrLoadModule( source( "sipXdao/src/client/database/sipxClientDatabaseService.ts" ) );
    restDatabaseAdapter = await server.ssrLoadModule( source( "dao/packages/server/src/database/backends/rest/abstractServerRestDatabaseAdapter.ts" ) );
    restAuthenticationAdapter = await server.ssrLoadModule( source( "dao/packages/server/src/authentication/backends/rest/serverRestAuthenticationAdapter.ts" ) );
    routeRequest = await server.ssrLoadModule( source( "sipXdao/src/server/action/routeRequest.ts" ) );
    createDocumentRecordAction = await server.ssrLoadModule( source( "dao/packages/server/src/database/backends/rest/createDocumentRecordAction.ts" ) );
    readDocumentRecordAction = await server.ssrLoadModule( source( "dao/packages/server/src/database/backends/rest/readDocumentRecordAction.ts" ) );
    updateDocumentRecordAction = await server.ssrLoadModule( source( "dao/packages/server/src/database/backends/rest/updateDocumentRecordAction.ts" ) );
    deleteDocumentRecordAction = await server.ssrLoadModule( source( "dao/packages/server/src/database/backends/rest/deleteDocumentRecordAction.ts" ) );
    documentRecordsAction = await server.ssrLoadModule( source( "dao/packages/server/src/database/backends/rest/documentRecordsAction.ts" ) );
    clientDatabaseAdapter = await server.ssrLoadModule( source( "dao/packages/client/src/database/backends/rest/abstractClientRestDatabaseAdapter.ts" ) );
    sipxAuthenticate = await server.ssrLoadModule( source( "sipXdao/src/server/action/sipxAuthenticate.ts" ) );
    loadAuthorizedEntity = await server.ssrLoadModule( source( "sipXdao/src/client/application/action/loadAuthorizedEntity.ts" ) );
    const application = new class extends sipxApplication.AbstractSipxApplication {
        isInitialized = false;
    }( "authentication-test", context );
    await application.start();
    await new database.GenericDatabaseService( context ).start();
} );

after( async () => {
    await server?.close();
} );

function timeout( promise ) {
    let timer;
    const deadline = new Promise( ( _resolve, reject ) => {
        timer = setTimeout( () => reject( new Error( "Operation did not settle" ) ), 1000 );
    } );
    return Promise.race( [promise, deadline] ).finally( () => clearTimeout( timer ) );
}

function createAction() {
    return new class extends common.AbstractAction {
        constructor() {
            super( { name: "test-action" } );
            this.startState = new common.AbstractState( { name: "Start", stateMachine: this } );
        }

        result() {
            return "finished";
        }
    }();
}

function createAuthorizedEntity( username = "alice" ) {
    const configuration = new sipxConfiguration.SipxConfigurationManager( common.Targets.Development );
    const service = new database.GenericDatabaseService(
        { ...context, configuration }, undefined, { symmetricCipher: { isEncrypted: () => false } }
    );
    const manager = new sipxRestDatabase.SipxRestDatabaseManager( { baseUrl: "https://localhost" } );
    const factory = new database.GenericDatabaseFactory( database.DatabasePlatforms.Rest, "sipx", manager, service );
    const entity = factory.newDocumentFromUri( "/rest/sipx/users/" + username + "?name=sipxUser" );
    entity.authorizations.length = 0;
    return entity;
}

test( "sipX users load independent configured rules before their first read", () => {
    const configuration = new sipxConfiguration.SipxConfigurationManager( common.Targets.Development );
    const service = new database.GenericDatabaseService( { ...context, configuration } );
    const manager = new sipxRestDatabase.SipxRestDatabaseManager( { baseUrl: "https://localhost" } );
    const factory = new database.GenericDatabaseFactory( database.DatabasePlatforms.Rest, "sipx", manager, service );
    const alice = factory.newDocumentFromUri( "/rest/sipx/users/alice?name=sipxUser" );
    const bob = factory.newDocumentFromUri( "/rest/sipx/users/bob?name=sipxUser" );
    const newUser = factory.collectionDatabaseFromDocumentName( "sipxUser" ).newDocument();

    assert.equal( alice.isAuthorized( "read", ":rest:sipx:users:alice" ), true );
    assert.equal( alice.isAuthorized( "read", ":rest:sipx:users:alice:firstName" ), true );
    assert.equal( alice.isAuthorized( "read", ":rest:sipx:users:bob" ), false );
    assert.equal( alice.isAuthorized( "update", ":rest:sipx:users:alice" ), false );
    for( const operation of ["read", "create", "update", "delete"] ) {
        assert.equal( alice.isAuthorized( operation, ":rest:sipx:users:alice:userProfile" ), operation === "read" );
        assert.equal( alice.isAuthorized( operation, ":rest:sipx:users:alice:userProfile:officeAddress:city" ), operation === "read" );
        assert.equal( alice.isAuthorized( operation, ":rest:sipx:users:bob:userProfile:officeAddress:city" ), false );
    }
    assert.equal( alice.isAuthorized( "update", ":rest:sipx:users:alice:permissions" ), false );
    assert.equal( alice.isAuthorized( "update", ":rest:sipx:users:alice:firstName" ), false );
    assert.equal( bob.isAuthorized( "read", ":rest:sipx:users:bob" ), true );
    assert.equal( newUser.isAuthorized( "read", ":rest:sipx:users:new" ), false );
    alice.authorizations.length = 0;
    assert.equal( bob.isAuthorized( "read", ":rest:sipx:users:bob" ), true );
    const anotherAlice = factory.newDocumentFromUri( "/rest/sipx/users/alice?name=sipxUser" );
    assert.equal( anotherAlice.isAuthorized( "read", ":rest:sipx:users:alice" ), true );
} );

test( "sipX users reject missing and malformed configured authorization rules", () => {
    const configuration = new sipxConfiguration.SipxConfigurationManager( common.Targets.Development );
    const service = new database.GenericDatabaseService( { ...context, configuration } );
    const manager = new sipxRestDatabase.SipxRestDatabaseManager( { baseUrl: "https://localhost" } );
    const factory = new database.GenericDatabaseFactory( database.DatabasePlatforms.Rest, "sipx", manager, service );
    for( const rules of [undefined, {}, [null], [{ namespace: "", authorizationTypes: ["read"] }],
        [{ namespace: ":users", authorizationTypes: ["invalid"] }],
        [{ namespace: ":users", authorizationTypes: "read" }]] ) {
        configuration.load( "authorizations", { sipxUser: rules } );
        assert.throws( () => factory.newDocumentFromUri( "/rest/sipx/users/alice?name=sipxUser" ),
            /Invalid authorization rule/ );
    }
    configuration.load( "authorizations", { sipxUser: [] } );
    const user = factory.newDocumentFromUri( "/rest/sipx/users/alice?name=sipxUser" );
    assert.equal( user.isAuthorized( "read", ":rest:sipx:users:alice" ), false );
} );

test( "authorized entity base loads and validates rules by document name", () => {
    const configuration = new sipxConfiguration.SipxConfigurationManager( common.Targets.Development );
    const rules = [{ namespace: ":examples:{id}", authorizationTypes: ["read", "write"] }];
    configuration.load( "authorizations", { otherEntity: rules, sipxUser: [] } );
    const service = new database.GenericDatabaseService( { ...context, configuration } );
    const manager = new sipxRestDatabase.SipxRestDatabaseManager( { baseUrl: "https://localhost" } );
    const factory = new database.GenericDatabaseFactory( database.DatabasePlatforms.Rest, "sipx", manager, service );
    const collection = factory.collectionDatabaseFromDocumentName( "sipxUser" );
    class OtherEntity extends database.AbstractAuthorizedEntity {
        constructor() { super( "otherEntity", collection, "/rest/sipx/users/example" ); }
    }
    const first = new OtherEntity();
    const second = new OtherEntity();
    assert.deepEqual( first.authorizations, rules );
    assert.equal( first.isAuthorized( "update", ":examples:example" ), true );
    first.authorizations[0].authorizationTypes.push( "delete" );
    assert.deepEqual( second.authorizations, rules );
    assert.deepEqual( rules[0].authorizationTypes, ["read", "write"] );
    configuration.load( "authorizations", { otherEntity: [{ namespace: ":examples", authorizationTypes: ["invalid"] }] } );
    assert.throws( () => new OtherEntity(), /Invalid authorization rule for otherEntity/ );
} );

test( "sipX database services clear their authorized entity when stopped", async () => {
    const configuration = new sipxServerConfiguration.SipxServerConfigurationManager( common.Targets.Development );
    const configuredContext = { ...context, configuration };
    const securityService = { symmetricCipher: { isEncrypted: () => false } };
    const services = [
        new sipxServerDatabaseService.SipxServerDatabaseService(
            configuredContext, { securityService, configurationManager: configuration }
        ),
        new sipxClientDatabaseService.SipxClientDatabaseService( configuredContext, "https://localhost", securityService )
    ];
    for( const service of services ) {
        await service.start();
        const factory = service.databaseFactory( database.DatabasePlatforms.Rest, "sipx" );
        const entity = factory.newDocumentFromUri( "/rest/sipx/users/alice?name=sipxUser" );
        await service.setAuthorizedEntity( entity );
        assert.equal( service.authorizedEntity(), entity );
        await service.stop();
        assert.equal( service.authorizedEntity(), undefined );
        assert.equal( service.isRunning, false );
    }
} );

test( "privileged server database service has full authorization", async () => {
    const configuration = new sipxServerConfiguration.SipxServerConfigurationManager( common.Targets.Development );
    const service = new sipxServerDatabaseService.SipxServerDatabaseService(
        { ...context, configuration },
        { securityService: { symmetricCipher: { isEncrypted: () => false } }, configurationManager: configuration, privileged: true }
    );
    await service.start();
    try {
        const entity = service.authorizedEntity();
        assert.ok( entity );
        for( const operation of ["list", "read", "create", "update", "delete"] ) {
            assert.equal( entity.isAuthorized( operation, ":rest:sipx:users:alice" ), true );
        }
    } finally {
        await service.stop();
    }
} );

test( "authorized entities support multiple operation types", async () => {
    assert.equal( common.NamespaceSeparator, ":" );
    assert.equal( common.ListSeparator, "," );
    assert.equal( common.SingleWildcard, "*" );
    assert.equal( common.MultipleWildcard, "**" );

    const entity = createAuthorizedEntity();
    entity.authorizations.push( {
        namespace: ":rest:sipx:users:alice:profile",
        authorizationTypes: ["read", "write"]
    } );
    for( const operation of ["read", "create", "update", "delete"] ) {
        assert.equal( entity.isAuthorized( operation, ":rest:sipx:users:alice:profile:photo" ), true );
    }
    assert.equal( entity.isAuthorized( "read", ":rest:sipx:users:alice:profile" ), true );
    assert.equal( entity.isAuthorized( "list", ":rest:sipx:users:alice:profile" ), false );
    assert.equal( entity.isAuthorized( "read", ":rest:sipx:users:alice" ), false );
    assert.equal( entity.isAuthorized( "read", ":rest:sipx:users:alice:other" ), false );
    assert.equal( entity.isAuthorized( "read", ":rest:sipx:users:bob:profile" ), false );
} );

test( "authorization helpers and manager respect operations, overrides and denial details", async () => {
    const entity = createAuthorizedEntity();
    const factory = entity.databaseFactory();
    const manager = factory.databaseManager;
    const service = factory.databaseService;
    const target = { namespace: () => ":rest:sipx:users:alice" };
    entity.authorizations.push( { namespace: target.namespace(), authorizationTypes: ["list", "read", "update"] } );

    assert.equal( entity.allowList( target ), true );
    assert.equal( entity.allowCreate( target ), false );
    assert.equal( entity.allowRead( target ), true );
    assert.equal( entity.allowRead( entity.firstName ), true );
    assert.equal( entity.allowCreate( entity.firstName ), false );
    assert.equal( entity.allowUpdate( target ), true );
    assert.equal( entity.allowDelete( target ), false );
    assert.equal( manager.authorize( "read", target ), false );
    await service.setAuthorizedEntity( entity );
    assert.equal( manager.authorize( "read", target ), true );
    assert.doesNotThrow( () => manager.requireAuthorization( "read", target ) );
    assert.throws( () => manager.requireAuthorization( "delete", target ), error => {
        assert.ok( error instanceof database.DatabasePermissionDeniedError );
        assert.equal( error.message, "permissionDenied" );
        assert.equal( error.authorizationType, "delete" );
        assert.equal( error.databaseEntity, target );
        return true;
    } );
    entity.authorizations[0].authorizationTypes = ["list", "update"];
    const collection = factory.collectionFromUri( entity.uri() );
    await assert.rejects( manager.readDocument( collection, entity ), error => {
        assert.ok( error instanceof database.DatabasePermissionDeniedError );
        assert.equal( error.authorizationType, "read" );
        assert.equal( error.databaseEntity, entity );
        return true;
    } );
    await assert.rejects( entity.read(), error =>
        error instanceof database.DatabasePermissionDeniedError &&
        error.authorizationType === "read" && error.databaseEntity === entity
    );
    manager.authorize = ( operation, candidate ) => operation === "create" && candidate === target;
    assert.doesNotThrow( () => manager.requireAuthorization( "create", target ) );
    assert.throws( () => manager.requireAuthorization( "read", target ), database.DatabasePermissionDeniedError );

    const configurationManager = new database.ConfigurationDatabaseManagerImpl();
    for( const operation of ["list", "read"] ) {
        assert.doesNotThrow( () => configurationManager.requireAuthorization( operation, target ) );
    }
    for( const operation of ["create", "update", "delete"] ) {
        assert.throws( () => configurationManager.requireAuthorization( operation, target ), database.DatabasePermissionDeniedError );
    }
} );

test( "the first matching authorization determines access", async () => {
    const entity = createAuthorizedEntity();
    const grant = ( namespace, ...authorizationTypes ) =>
        ( { namespace, authorizationTypes } );
    const restricted = grant( ":rest:sipx:users:alice:administrator", "none" );
    const selfRead = grant( ":rest:sipx:users:alice", "read" );
    const allUsers = grant( ":rest:sipx:users", "all" );
    entity.authorizations.push( restricted, selfRead, allUsers );
    for( const operation of ["list", "create", "read", "update", "delete", "write", "all", "none"] ) {
        assert.equal( entity.isAuthorized( operation, ":rest:sipx:users:alice:administrator" ), false );
    }
    assert.equal( entity.isAuthorized( "read", ":rest:sipx:users:alice:photo" ), true );
    assert.equal( entity.isAuthorized( "update", ":rest:sipx:users:alice:photo" ), false );
    for( const operation of ["list", "create", "read", "update", "delete", "write", "all"] ) {
        assert.equal( entity.isAuthorized( operation, ":rest:sipx:users:bob" ), true );
    }
    assert.equal( entity.isAuthorized( "none", ":rest:sipx:users:bob" ), false );
    assert.equal( entity.isAuthorized( "read", ":rest:sipx:organizations" ), false );

    entity.authorizations.splice( 0, entity.authorizations.length, allUsers, restricted, selfRead );
    assert.equal( entity.isAuthorized( "update", ":rest:sipx:users:alice:administrator" ), true );
    entity.authorizations.splice( 0, entity.authorizations.length, selfRead, allUsers, grant( ":rest:sipx:users:alice", "all" ) );
    assert.equal( entity.isAuthorized( "update", ":rest:sipx:users:alice" ), false );
    entity.authorizations.length = 0;
    assert.equal( entity.isAuthorized( "read", ":rest:sipx:users:alice" ), false );
} );

test( "namespace patterns match alternatives and wildcard segments", () => {
    const entity = createAuthorizedEntity();
    const check = ( pattern, matches, misses ) => {
        entity.authorizations.splice( 0, entity.authorizations.length, { namespace: pattern, authorizationTypes: ["read"] } );
        for( const namespace of matches ) {
            assert.equal( entity.isAuthorized( "read", namespace ), true, `${pattern} should match ${namespace}` );
        }
        for( const namespace of misses ) {
            assert.equal( entity.isAuthorized( "read", namespace ), false, `${pattern} should not match ${namespace}` );
        }
    };
    check( ":rest:sipx:organizations:acme,foo,bar:users-group",
        [":rest:sipx:organizations:acme:users-group", ":rest:sipx:organizations:foo:users-group:alice"],
        [":rest:sipx:organizations:other:users-group"] );
    check( ":rest:sipx:organizations:*:users-group",
        [":rest:sipx:organizations:acme:users-group", ":rest:sipx:organizations:foo:users-group:alice"],
        [":rest:sipx:organizations:users-group", ":rest:sipx:organizations:a:b:users-group"] );
    check( ":users:alice:**", [":users:alice:photo", ":users:alice:home:street"], [":users:alice", ":users:bob:photo"] );
    check( ":users:**:photo", [":users:photo", ":users:alice:photo", ":users:alice:home:photo"],
        [":users:alice", ":users:alice:photo2"] );
    check( ":users:alice", [":users:alice", ":users:alice:photo"], [":users:alice2"] );
    check( ":users:alice:photo,displayName", [":users:alice:photo", ":users:alice:displayName"],
        [":users:alice:administrator"] );
    check( ":users:*", [":users:alice", ":users:bob:photo"], [":users"] );
} );

test( "authorization placeholders use the entity's current property values", () => {
    const entity = createAuthorizedEntity();
    entity.company = new database.ReferencePropertyImpl( entity );
    entity.regionNumber = new database.NumberPropertyImpl( entity );
    entity.authorizations.push(
        { namespace: ":rest:sipx:organizations:{company}:users", authorizationTypes: ["list", "read"] },
        { namespace: ":regions:{regionNumber}", authorizationTypes: ["read"] },
        { namespace: ":fallback:{firstName}", authorizationTypes: ["none"] },
        { namespace: ":fallback", authorizationTypes: ["read"] }
    );
    assert.equal( entity.company.namespaceValue(), undefined );
    assert.equal( entity.regionNumber.namespaceValue(), undefined );
    assert.equal( entity.isAuthorized( "read", ":rest:sipx:organizations:acme:users" ), false );
    assert.equal( entity.isAuthorized( "read", ":fallback:any" ), true );

    entity.company.setValue( new database.ReferenceHandle( {
        path: "/rest/sipx/organizations/acme",
        uri: "/rest/sipx/organizations/acme?name=organization"
    } ) );
    entity.regionNumber.setValue( 0 );
    assert.equal( entity.company.namespaceValue(), "acme" );
    assert.equal( entity.regionNumber.namespaceValue(), "0" );
    assert.equal( entity.isAuthorized( "list", ":rest:sipx:organizations:acme:users" ), true );
    assert.equal( entity.isAuthorized( "read", ":rest:sipx:organizations:acme:users:alice" ), true );
    assert.equal( entity.isAuthorized( "read", ":rest:sipx:organizations:foo:users" ), false );
    assert.equal( entity.isAuthorized( "read", ":regions:0" ), true );
    entity.company.setValue( new database.ReferenceHandle( {
        path: "/rest/sipx/organizations/foo",
        uri: "/rest/sipx/organizations/foo?name=organization"
    } ) );
    assert.equal( entity.isAuthorized( "read", ":rest:sipx:organizations:foo:users" ), true );
    assert.equal( entity.isAuthorized( "read", ":rest:sipx:organizations:acme:users" ), false );
    entity.firstName.setValue( "blocked" );
    assert.equal( entity.isAuthorized( "read", ":fallback:blocked" ), false );
    assert.equal( entity.isAuthorized( "read", ":fallback:other" ), true );

    entity.authorizations.splice( 0, entity.authorizations.length,
        { namespace: ":users:{firstName}", authorizationTypes: ["read"] } );
    for( const value of ["*", "**", "{id}"] ) {
        entity.firstName.setValue( value );
        assert.equal( entity.isAuthorized( "read", ":users:" + value ), true );
        assert.equal( entity.isAuthorized( "read", ":users:alice" ), false );
    }
    entity.firstName.setValue( "alice,bob" );
    assert.equal( entity.isAuthorized( "read", ":users:alice" ), true );
    assert.equal( entity.isAuthorized( "read", ":users:bob" ), true );
    assert.equal( entity.isAuthorized( "read", ":users:charlie" ), false );
    entity.firstName.setValue( "alice:bob" );
    assert.equal( entity.isAuthorized( "read", ":users:alice:bob" ), false );
    entity.firstName.setValue( "" );
    assert.equal( entity.isAuthorized( "read", ":users:" ), false );
    entity.authorizations.splice( 0, entity.authorizations.length,
        { namespace: ":users:public,{id}", authorizationTypes: ["read"] } );
    assert.equal( entity.isAuthorized( "read", ":users:alice" ), true );
    assert.equal( entity.isAuthorized( "read", ":users:public" ), true );
    assert.equal( entity.isAuthorized( "read", ":users:bob" ), false );
} );

test( "list namespace values match any current text, definition or reference ID", () => {
    const entity = createAuthorizedEntity();
    entity.roles = new database.DefinitionsPropertyImpl( entity, "role", { User: "user", Admin: "admin" } );
    entity.authorizations.push(
        { namespace: ":aliases:{aliases}:roles:{roles}:groups:{groups}", authorizationTypes: ["read"] }
    );
    assert.equal( entity.aliases.namespaceValue(), undefined );
    assert.equal( entity.roles.namespaceValue(), undefined );
    assert.equal( entity.groups.namespaceValue(), undefined );
    entity.aliases.setDefaultValue( ["fallback"] );
    entity.roles.setDefaultValue( ["user"] );
    assert.equal( entity.aliases.namespaceValue(), "fallback" );
    assert.equal( entity.roles.namespaceValue(), "user" );
    entity.aliases.setValue( ["alice", "bob"] );
    entity.roles.setValue( ["user", "admin"] );
    const handle = id => new database.ReferenceHandle( {
        path: "/rest/sipx/groups/" + id,
        uri: "/rest/sipx/groups/" + id + "?name=sipxGroup"
    } );
    entity.groups.setValue( new Map( [["first", handle( "first" )], ["second", handle( "second" )]] ) );
    assert.equal( entity.aliases.namespaceValue(), "alice,bob" );
    assert.equal( entity.roles.namespaceValue(), "user,admin" );
    assert.equal( entity.groups.namespaceValue(), "first,second" );
    assert.equal( entity.isAuthorized( "read", ":aliases:alice:roles:admin:groups:second" ), true );
    assert.equal( entity.isAuthorized( "read", ":aliases:bob:roles:user:groups:first:profile" ), true );
    assert.equal( entity.isAuthorized( "read", ":aliases:other:roles:admin:groups:first" ), false );
    assert.equal( entity.isAuthorized( "read", ":aliases:alice:roles:other:groups:first" ), false );
    assert.equal( entity.isAuthorized( "read", ":aliases:alice:roles:admin:groups:other" ), false );
    entity.aliases.setValue( ["*", "", "bob"] );
    assert.equal( entity.isAuthorized( "read", ":aliases:other:roles:admin:groups:first" ), false );
    assert.equal( entity.isAuthorized( "read", ":aliases::roles:admin:groups:first" ), false );
    assert.equal( entity.isAuthorized( "read", ":aliases:*:roles:admin:groups:first" ), true );
    entity.groups.setValue( new Map( [["second", handle( "second" )]] ) );
    assert.equal( entity.isAuthorized( "read", ":aliases:bob:roles:admin:groups:first" ), false );
    assert.equal( entity.isAuthorized( "read", ":aliases:bob:roles:admin:groups:second" ), true );
    entity.aliases.setValue( [] );
    assert.equal( entity.aliases.namespaceValue(), "" );
    assert.equal( entity.isAuthorized( "read", ":aliases:bob:roles:admin:groups:second" ), false );
} );

test( "namespace values use property defaults, definitions, and owner references", () => {
    const entity = createAuthorizedEntity();
    entity.regionNumber = new database.NumberPropertyImpl( entity, 42 );
    entity.role = new database.DefinitionPropertyImpl( entity, "role", { User: "user", Admin: "admin" }, "user" );
    entity.companyOwner = new database.OwnerPropertyImpl( entity, "organizations", "organization" );
    assert.equal( entity.regionNumber.namespaceValue(), "42" );
    assert.equal( entity.role.namespaceValue(), "user" );
    assert.equal( entity.companyOwner.namespaceValue(), undefined );
    entity.companyOwner.setValue( new database.ReferenceHandle( {
        path: "/rest/sipx/organizations/acme", uri: "/rest/sipx/organizations/acme"
    } ) );
    assert.equal( entity.companyOwner.namespaceValue(), "acme" );
    entity.authorizations.push( {
        namespace: ":organizations:{companyOwner}:regions:{regionNumber}:roles:{role}",
        authorizationTypes: ["read"]
    } );
    assert.equal( entity.isAuthorized( "read", ":organizations:acme:regions:42:roles:user" ), true );
    entity.role.setValue( "admin" );
    assert.equal( entity.isAuthorized( "read", ":organizations:acme:regions:42:roles:user" ), false );
    assert.equal( entity.isAuthorized( "read", ":organizations:acme:regions:42:roles:admin" ), true );
} );

test( "unsupported and unknown namespace properties fail explicitly", () => {
    const entity = createAuthorizedEntity();
    entity.enabled = new database.BooleanPropertyImpl( entity );
    entity.confirmed = new database.ConfirmationPropertyImpl( entity );
    for( const value of [undefined, false, true] ) {
        entity.enabled.setValue( value );
        entity.confirmed.setValue( value );
        assert.throws( () => entity.enabled.namespaceValue(), /does not support namespace values: boolean/ );
        assert.throws( () => entity.confirmed.namespaceValue(), /does not support namespace values: confirmation/ );
    }
    entity.authorizations.push( { namespace: ":users:{enabled}", authorizationTypes: ["read"] } );
    assert.throws( () => entity.isAuthorized( "read", ":users:true" ), /does not support namespace values: boolean/ );
    entity.authorizations.length = 0;
    entity.authorizations.push( { namespace: ":users:{missing}", authorizationTypes: ["read"] } );
    assert.throws( () => entity.isAuthorized( "read", ":users:alice" ), /unknown entity property: missing/ );
    entity.authorizations.splice( 0, entity.authorizations.length,
        { namespace: ":users:{confirmed}", authorizationTypes: ["read"] } );
    assert.throws( () => entity.isAuthorized( "read", ":users:alice" ), /does not support namespace values: confirmation/ );
} );

test( "authorized entity subclasses can override rules based on loaded properties", () => {
    const shell = createAuthorizedEntity();
    const entity = new class extends sipxUser.SipxUserImpl {
        isAuthorized( operation, namespace ) {
            if( this.firstName.value() === "administrator" ) {
                return true;
            }
            if( operation === "read" && namespace === this.namespace() ) {
                return true;
            }
            return super.isAuthorized( operation, namespace );
        }
    }( shell.collectionDatabase, "/rest/sipx/users/alice" );
    entity.authorizations.push( { namespace: ":rest:sipx:groups", authorizationTypes: ["read"] } );
    assert.equal( entity.isAuthorized( "read", entity.namespace() ), true );
    assert.equal( entity.isAuthorized( "update", entity.namespace() ), false );
    assert.equal( entity.isAuthorized( "read", ":rest:sipx:groups" ), true );
    entity.firstName.setValue( "administrator" );
    assert.equal( entity.isAuthorized( "update", ":rest:sipx:users:bob" ), true );
} );

test( "database namespaces follow paths and embedded property keys", async () => {
    const databaseService = new database.GenericDatabaseService( {
        ...context,
        configuration: new sipxConfiguration.SipxConfigurationManager( common.Targets.Development )
    } );
    await databaseService.start();
    const databaseManager = new sipxRestDatabase.SipxRestDatabaseManager( { baseUrl: "https://localhost" } );
    const databaseFactory = new database.GenericDatabaseFactory(
        database.DatabasePlatforms.Rest, "sipx", databaseManager, databaseService
    );
    const users = databaseFactory.collectionDatabaseFromDocumentName( "sipxUser" );
    const alice = databaseFactory.newDocumentFromUri( "/rest/sipx/users/alice?name=sipxUser" );
    const newUser = users.newDocument();
    const rootGroup = new database.CollectionGroupDatabaseImpl(
        databaseManager, "users", undefined, ["sipxUser"]
    );
    const organizations = new database.CollectionDatabaseImpl(
        databaseManager, "organizations", undefined, ["entity"]
    );
    const organization = new database.GenericDatabaseDocument(
        "entity", organizations, "/rest/sipx/organizations/acme"
    );
    const organizationUsers = new database.CollectionGroupDatabaseImpl(
        databaseManager, "users", undefined, ["sipxUser"], false, false, organization
    );
    const ownedCollection = new database.CollectionDatabaseImpl(
        databaseManager, "contacts", undefined, ["sipxUser"], false, false, alice
    );
    const ownedGroup = new database.CollectionGroupDatabaseImpl(
        databaseManager, "contacts", undefined, ["sipxUser"], false, false, alice
    );
    class Address extends database.GenericDatabaseSubdocument {
        constructor( parent, key ) {
            super( "address", parent, key );
            this.street = new database.TextPropertyImpl( this );
        }
    }
    const address = new Address( alice, "homeAddress" );
    const nestedAddress = new Address( address, "additionalAddress" );

    assert.equal( users.namespace(), ":rest:sipx:users" );
    assert.equal( rootGroup.namespace(), ":rest:sipx:users-group" );
    assert.equal( organizationUsers.namespace(), ":rest:sipx:organizations:acme:users-group" );
    assert.equal( alice.namespace(), ":rest:sipx:users:alice" );
    assert.equal( newUser.namespace(), ":rest:sipx:users:new" );
    assert.equal( alice.firstName.namespace(), ":rest:sipx:users:alice:firstName" );
    assert.equal( ownedCollection.namespace(), ":rest:sipx:users:alice:contacts" );
    assert.equal( ownedGroup.namespace(), ":rest:sipx:users:alice:contacts-group" );
    assert.equal( address.namespace(), ":rest:sipx:users:alice:homeAddress" );
    assert.equal( address.street.namespace(), ":rest:sipx:users:alice:homeAddress:street" );
    assert.equal( nestedAddress.street.namespace(), ":rest:sipx:users:alice:homeAddress:additionalAddress:street" );
    alice.id.setValue( "bob" );
    assert.equal( address.street.namespace(), ":rest:sipx:users:bob:homeAddress:street" );
} );

test( "JSON-backed generic factory creates XML-capable sipX users", async () => {
    const databaseService = new database.GenericDatabaseService( {
        ...context,
        configuration: new sipxConfiguration.SipxConfigurationManager( common.Targets.Development )
    } );
    await databaseService.start();
    const databaseManager = new sipxRestDatabase.SipxRestDatabaseManager( { baseUrl: "https://localhost" } );
    databaseManager.authorize = () => true;
    const databaseFactory = new database.GenericDatabaseFactory(
        database.DatabasePlatforms.Rest,
        sipxRestDatabase.sipxRestDatabaseName,
        databaseManager,
        databaseService
    );
    const user = databaseFactory.newDocumentFromUri( "/rest/sipx/users/example" );
    assert.ok( user instanceof sipxUser.SipxUserImpl );
    user.fromXml( "<user><userName>example</userName><firstName>Example</firstName><pin>1234</pin></user>" );
    assert.equal( user.id.value(), "example" );
    assert.equal( user.firstName.value(), "Example" );
    assert.match( user.toXml(), /<userName>example<\/userName>/ );
    assert.match( user.toXml(), /<pin>1234<\/pin>/ );
    assert.ok( databaseManager.xmlDocument( "/rest/sipx/users/example" ) instanceof sipxUser.SipxUserImpl );
    assert.throws( () => databaseManager.xmlDocument( "/rest/sipx/settings/example" ),
        /Document does not implement XmlObject/ );
} );

test( "sipX users use JSON CRUD with username IDs and retain credentials", async () => {
    const originalFetch = globalThis.fetch;
    const configuration = new sipxConfiguration.SipxConfigurationManager( common.Targets.Development );
    const databaseService = new database.GenericDatabaseService(
        { ...context, configuration }, undefined, { symmetricCipher: { isEncrypted: () => false } }
    );
    await databaseService.start();
    const manager = new sipxRestDatabase.SipxRestDatabaseManager( { baseUrl: "https://localhost" } );
    const factory = new database.GenericDatabaseFactory(
        database.DatabasePlatforms.Rest, "sipx", manager, databaseService
    );
    const users = factory.collectionDatabaseFromDocumentName( "sipxUser" );
    const uri = "/rest/sipx/users/alice+test";
    const requests = [];
    const userData = {
        id: 42, userName: "alice+test", firstName: "Alice", pintoken: "1234",
        sipPassword: "sip-secret", voicemailPin: "voicemail-token", aliases: ["other"],
        groups: [{ id: 13, name: "staff", weight: 5, description: "Staff", count: null }],
        permissions: ["Voicemail"],
        userProfile: {
            emailAddress: "alice@example.test", jobTitle: "Engineer", enabled: true,
            officeAddress: { street: "Example Street", city: "Example City" }
        }
    };
    try {
        globalThis.fetch = async ( url, options ) => {
            requests.push( { url, ...options } );
            if( options.method === "GET" ) {
                return Response.json( url.endsWith( "/api/users" ) ? { users: [userData] } : userData );
            }
            return new Response( null, { status: 204 } );
        };
        const records = await manager.documentRecords( users );
        assert.deepEqual( [...records.keys()], [uri] );
        const record = await manager.readDocumentRecord( uri );
        assert.equal( record.sipxId, "42" );
        assert.equal( record.pin, "1234" );
        assert.equal( record.sipPassword, "sip-secret" );
        assert.equal( record.voicemailPin, "voicemail-token" );
        assert.equal( record.userProfile.jobTitle, "Engineer" );
        assert.equal( record.userProfile.officeAddress.city, "Example City" );
        assert.deepEqual( record.permissions, ["Voicemail"] );
        assert.deepEqual( record.groups, [{
            path: "/rest/sipx/groups/13", uri: "/rest/sipx/groups/13", title: "staff"
        }] );
        const user = await factory.documentFromRecord( uri, { ...record } );
        assert.equal( user.id.value(), "alice+test" );
        assert.equal( user.sipxId.value(), "42" );
        assert.equal( user.pin.textType, database.TextTypes.Password );
        assert.equal( user.sipPassword.textType, database.TextTypes.Password );
        await manager.createDocumentRecord( uri, record );
        await manager.updateDocumentRecord( uri, record );
        assert.equal( await manager.deleteDocumentRecord( uri ), true );
        assert.deepEqual( requests.map( request => [request.method, request.url] ), [
            ["GET", "https://localhost/api/users"],
            ["GET", "https://localhost/api/users/alice%2Btest"],
            ["POST", "https://localhost/api/users"],
            ["PUT", "https://localhost/api/users/alice%2Btest"],
            ["DELETE", "https://localhost/api/users/alice%2Btest"]
        ] );
        for( const request of requests.slice( 2, 4 ) ) {
            const body = JSON.parse( request.body );
            assert.equal( body.userName, "alice+test" );
            assert.equal( body.pintoken, "1234" );
            assert.equal( body.sipPassword, "sip-secret" );
            assert.deepEqual( body.aliases, ["other"] );
            assert.deepEqual( body.groups, [{ name: "staff" }] );
            assert.deepEqual( body.userProfile, {
                emailAddress: "alice@example.test", jobTitle: "Engineer", enabled: true,
                officeAddress: { street: "Example Street", city: "Example City" }
            } );
            assert.equal( body.voicemailPin, undefined );
            assert.equal( body.permissions, undefined );
        }
        assert.equal( await manager.readDocumentRecord( "/rest/sipx/users/other" ), undefined );
        await assert.rejects( manager.newDocumentRecordId( users ), /user ID is required/ );
        user.fromJson( JSON.stringify( { id: 42, userName: "alice+test" } ) );
        assert.equal( user.pin.value(), undefined );
        assert.equal( user.sipPassword.value(), undefined );
        assert.equal( user.email.value(), undefined );
        assert.equal( user.aliases.values(), undefined );
        assert.equal( user.groups.referenceHandles().size, 0 );
        assert.equal( JSON.parse( await user.toJson() ).aliases, undefined );
        assert.throws( () => user.fromJson( '{"pintoken":"private-value",' ), error =>
            error.message === "Invalid sipX user JSON" );
        assert.throws( () => user.fromJson( JSON.stringify( { id: 1, userName: "a/b" } ) ),
            /unsupported userName/ );
    } finally {
        globalThis.fetch = originalFetch;
    }
} );

test( "geolocation properties store and parse only their geolocation value", async () => {
    const configuration = new sipxConfiguration.SipxConfigurationManager( common.Targets.Development );
    const service = new database.GenericDatabaseService(
        { ...context, configuration }, undefined, { symmetricCipher: { isEncrypted: () => false } }
    );
    const manager = new sipxRestDatabase.SipxRestDatabaseManager( { baseUrl: "https://localhost" } );
    const factory = new database.GenericDatabaseFactory( database.DatabasePlatforms.Rest, "sipx", manager, service );
    const user = factory.newDocumentFromUri( "/rest/sipx/users/example?name=sipxUser" );
    user.location = new database.GeolocationPropertyImpl( user );
    const property = user.location;
    const location = { lat: 59.91, lng: 10.75, zoom: 12 };
    assert.equal( property.type, database.PropertyTypes.Geolocation );
    assert.equal( property.geolocation(), undefined );
    property.setGeolocation( location );
    assert.deepEqual( property.value(), location );
    assert.deepEqual( property.data(), location );
    const record = {};
    await property.toRecord( record );
    assert.deepEqual( record.location, location );
    property.setGeolocation( undefined );
    assert.equal( property.geolocation(), undefined );
    property.fromRecord( record );
    assert.deepEqual( property.geolocation(), location );
    property.fromRecord( { location: JSON.stringify( location ) } );
    assert.deepEqual( property.geolocation(), location );
    property.setValue( { lat: 0, lng: 0 } );
    assert.deepEqual( property.geolocation(), { lat: 0, lng: 0 } );
    property.fromRecord( {} );
    assert.equal( property.geolocation(), undefined );
    assert.equal( "countryProperty" in property, false );
    assert.equal( "addressProperty" in property, false );
} );

test( "database logging call sites stringify documents only when logging is enabled", async () => {
    const configuration = new sipxConfiguration.SipxConfigurationManager( common.Targets.Development );
    const service = new database.GenericDatabaseService(
        { ...context, configuration }, undefined, { symmetricCipher: { isEncrypted: () => false } }
    );
    const manager = new sipxRestDatabase.SipxRestDatabaseManager( { baseUrl: "https://localhost" } );
    const factory = new database.GenericDatabaseFactory( database.DatabasePlatforms.Rest, "sipx", manager, service );
    const users = factory.collectionDatabaseFromDocumentName( "sipxUser" );
    const user = factory.newDocumentFromUri( "/rest/sipx/users/example?name=sipxUser" );
    const otherUser = factory.newDocumentFromUri( "/rest/sipx/users/other?name=sipxUser" );
    user.toString = () => "example-summary";
    otherUser.toString = () => "other-summary";
    const logger = database.log;
    const original = {
        traceEnabled: logger.traceEnabled, debugEnabled: logger.debugEnabled,
        traceIn: logger.traceIn, traceOut: logger.traceOut, debug: logger.debug
    };
    const entries = [];
    logger.traceEnabled = () => true;
    logger.debugEnabled = () => true;
    logger.traceIn = ( ...parameters ) => entries.push( parameters );
    logger.traceOut = ( ...parameters ) => entries.push( parameters );
    logger.debug = ( ...parameters ) => entries.push( parameters );
    try {
        const monitor = { onNotify: async () => {} };
        const documents = new Map( [["example", user], ["other", otherUser]] );
        await users.notifyMonitor( monitor, common.Observations.Create, documents );
        const input = entries.find( entry => entry[1] === "notifyMonitor()" && entry[4]?.databaseDocuments );
        const output = entries.find( entry => entry[1] === "notifyMonitor()" && entry[2]?.result );
        assert.deepEqual( [...input[4].databaseDocuments], [["example", "example-summary"], ["other", "other-summary"]] );
        assert.deepEqual( [...output[2].result], [["example", "example-summary"], ["other", "other-summary"]] );

        entries.length = 0;
        await users.notifyMonitor( monitor, common.Observations.Create, new Map( [["example", user]] ) );
        assert.equal( entries.find( entry => entry[2]?.resultDocument )?.[2].resultDocument, "example-summary" );

        entries.length = 0;
        await user.groups.onNotify( users, "unused", undefined, user );
        await user.groups.onNotify( users, "unused", undefined, documents );
        await user.groups.onNotify( users, "unused", undefined, { pin: "private-record" } );
        await user.groups.onNotify( users, "unused", undefined, new Map( [["example", { pin: "private-record" }]] ) );
        const notifications = entries.filter( entry => entry[0] === "onNotify()" && entry.length === 4 );
        assert.equal( notifications[0][3], "example-summary" );
        assert.deepEqual( [...notifications[1][3]], [["example", "example-summary"], ["other", "other-summary"]] );
        assert.equal( notifications[2][3], "[non-document payload]" );
        assert.deepEqual( [...notifications[3][3]], [["example", "[non-document payload]"]] );

        user.toString = () => { throw new Error( "Disabled logging formatted a document" ); };
        logger.traceEnabled = () => false;
        logger.debugEnabled = () => false;
        await users.notifyMonitor( monitor, common.Observations.Create, new Map( [["example", user]] ) );
        await user.groups.onNotify( users, "unused", undefined, user );
    } finally {
        Object.assign( logger, original );
    }
} );

test( "database record and serialized document payloads are not included in logs or conversion errors", async () => {
    const mongoModule = await server.ssrLoadModule(
        source( "dao/packages/server/src/database/backends/mongo/mongoDatabaseManager.ts" )
    );
    const firestoreModule = await server.ssrLoadModule(
        source( "dao/packages/database/src/backends/firestore/abstractFirestoreDatabaseManager.ts" )
    );
    const configuration = new sipxConfiguration.SipxConfigurationManager( common.Targets.Development );
    const service = new database.GenericDatabaseService(
        { ...context, configuration }, undefined, { symmetricCipher: { isEncrypted: () => false } }
    );
    const manager = new sipxRestDatabase.SipxRestDatabaseManager( { baseUrl: "https://localhost" } );
    const factory = new database.GenericDatabaseFactory( database.DatabasePlatforms.Rest, "sipx", manager, service );
    const user = factory.newDocumentFromUri( "/rest/sipx/users/example?name=sipxUser" );
    const logger = database.log;
    const original = {
        traceIn: logger.traceIn, traceOut: logger.traceOut, warn: logger.warn
    };
    const entries = [];
    logger.traceIn = ( ...parameters ) => entries.push( parameters );
    logger.traceOut = ( ...parameters ) => entries.push( parameters );
    logger.warn = ( ...parameters ) => entries.push( parameters );
    const secret = "private-record-content";
    try {
        const descriptor = new database.PropertyDescriptorImpl( user, "descriptor" );
        descriptor.fromRecord( { unrelated: secret } );
        assert.deepEqual( entries.find( entry => entry[0] === "fromRecord()" ), ["fromRecord()"] );
        assert.throws( () => descriptor.fromJson( '{"secret":"' + secret + '",}' ),
            error => error.message === "Invalid database object JSON" );
        descriptor.extraMap = new database.MapPropertyImpl( descriptor, database.PropertyTypes.Map );
        assert.throws( () => descriptor.fromJson( JSON.stringify( {
            extraMap: { item: '{"secret":"' + secret + '",}' }
        } ) ), /Invalid JSON in map property/ );
        user.fromXml( "<user><userName>example</userName><pin>" + secret + "</pin></user>" );
        assert.match( user.toXml(), /private-record-content/ );
        user.fromJson( JSON.stringify( { id: 42, userName: "example", pintoken: secret } ) );
        assert.match( await user.toJson(), /private-record-content/ );
        user.definition = new database.DefinitionPropertyImpl( user, "example", {} );
        user.definition.fromRecord( { definition: { secret } } );

        const firestoreManager = new firestoreModule.AbstractFirestoreDatabaseManager( {
            clientEncryption: false, useArchive: false, converter: {}, firebase: {}
        } );
        firestoreManager.requireAuthorization = () => {};
        firestoreManager.databaseRecordQuery = () => ( {
            get: async () => ( { docs: [{ data: () => ( { secret, toString: () => secret } ) }] } )
        } );
        const firestoreResult = await firestoreManager.database( { collectionName: () => "users" } );
        assert.equal( firestoreResult.size, 0 );
        assert.ok( entries.some( entry => entry[0] === "Missing path in document" && entry[1] === "users" ) );

        const configManager = new database.ConfigurationDatabaseManagerImpl();
        configManager.setDatabaseFactory( { documentFromRecord: async () => undefined } );
        const configRecord = { path: "/configuration/example", secret, toString: () => secret };
        await assert.rejects( configManager.loadConfigDocument( configRecord ),
            error => error.message === "Could not read document from path: /configuration/example" );
        await assert.rejects( configManager.loadConfigDocument( JSON.stringify( configRecord ) ),
            /Could not read document from path/ );

        const mongoManager = new mongoModule.MongoDatabaseManager( {
            uri: "mongodb://localhost", databaseName: "test", clientEncryption: false,
            useArchive: false, converter: {}, nestedCollections: false
        } );
        mongoManager.setDatabaseFactory( {
            documentId: () => "507f1f77bcf86cd799439011",
            decodeUriQuery: () => undefined,
            uriFromCollectionName: ( collection, id ) => "/" + collection + "/" + id,
            uriToPath: uri => uri
        } );
        const bsonDocument = mongoManager.includeUri( "/users/507f1f77bcf86cd799439011", { secret } );
        const [uri, restored] = mongoManager.stripUri( bsonDocument, "users" );
        assert.equal( uri, "/users/507f1f77bcf86cd799439011" );
        assert.equal( restored.secret, secret );
        assert.throws( () => mongoManager.stripUri( { secret, toString: () => secret }, "users" ),
            error => error.message === "Document record has no _id field" );
        mongoManager.nestedCollections = true;
        assert.throws( () => mongoManager.stripUri( { _id: "id", secret, toString: () => secret }, "users" ),
            error => error.message === "Document record has no _collection field" );

        assert.doesNotMatch( entries.flat().map( value =>
            value instanceof Error ? value.message : JSON.stringify( value ) ).join( " " ), /private-record-content/ );
    } finally {
        Object.assign( logger, original );
    }
} );

test( "database object and property logging masks password properties", () => {
    const configuration = new sipxConfiguration.SipxConfigurationManager( common.Targets.Development );
    const service = new database.GenericDatabaseService(
        { ...context, configuration }, undefined, { symmetricCipher: { isEncrypted: () => false } }
    );
    const manager = new sipxRestDatabase.SipxRestDatabaseManager( { baseUrl: "https://localhost" } );
    const factory = new database.GenericDatabaseFactory( database.DatabasePlatforms.Rest, "sipx", manager, service );
    const user = factory.newDocumentFromUri( "/rest/sipx/users/example?name=sipxUser" );
    user.fromJson( JSON.stringify( {
        id: 42, userName: "example", firstName: "Example", pintoken: "private-pin",
        sipPassword: "private-sip", voicemailPin: "private-voicemail",
        userProfile: { jobTitle: "Engineer", homeAddress: { city: "Example City" } },
        groups: [{ id: 13, name: "staff" }]
    } ) );
    class SecretSubdocument extends database.GenericDatabaseSubdocument {
        constructor( parent, parentKey ) {
            super( "secret", parent, parentKey );
            this.secret = new database.TextPropertyImpl( this, database.TextTypes.Password );
            this.secret.setValue( "private-nested" );
        }
    }
    user.secretSubdocument = new database.SubdocumentPropertyImpl(
        user, () => new SecretSubdocument( user, "secretSubdocument" )
    );
    user.secretSubdocuments = new database.SubdocumentsPropertyImpl(
        user, () => new SecretSubdocument( user, "secretSubdocuments" )
    );
    user.secretSubdocuments.setSubdocument( user.secretSubdocuments.newSubdocument() );

    assert.equal( user.pin.toString(), "*****" );
    assert.equal( user.firstName.toString(), '"Example"' );
    const description = user.toString();
    assert.match( description, /pin: \*\*\*\*\*/ );
    assert.match( description, /sipPassword: \*\*\*\*\*/ );
    assert.match( description, /voicemailPin: \*\*\*\*\*/ );
    assert.match( description, /jobTitle: "Engineer"/ );
    assert.match( description, /city: "Example City"/ );
    assert.match( description, /groups: \{.*13/ );
    assert.match( description, /secretSubdocument: SecretSubdocument \{[^}]*secret: \*\*\*\*\*/ );
    assert.match( description, /secretSubdocuments: \{[^}]*secret: \*\*\*\*\*/ );
    assert.doesNotMatch( description, /private-pin|private-sip|private-voicemail|private-nested|_previousValues/ );

    const captured = [];
    const originalConsole = { error: console.error, warn: console.warn, info: console.info, debug: console.debug };
    for( const method of Object.keys( originalConsole ) ) {
        console[method] = ( ...parameters ) => captured.push( parameters );
    }
    try {
        const logger = common.LoggerFactory.logger( "password-logging-test", common.LogLevels.Trace );
        const error = new Error( "unchanged error" );
        const date = new Date( "2026-01-01T00:00:00Z" );
        const summary = { toString: () => "concise summary" };
        const nested = { user, properties: [user.pin], map: new Map( [["password", user.sipPassword]] ), date, summary };
        nested.circular = nested;
        logger.error( "error", user.pin, error );
        logger.warn( "warn", nested );
        logger.info( "info", user );
        logger.debug( "debug", user.pin );
        logger.traceIn( "trace", user );
        logger.traceOut( "trace", user );
        logger.traceInOut( "trace", user );
        assert.equal( captured.length, 7 );
        assert.equal( captured[0][3], "*****" );
        assert.equal( captured[0][4], error );
        assert.equal( captured[1][3].user, description );
        assert.deepEqual( captured[1][3].properties, ["*****"] );
        assert.equal( captured[1][3].map.get( "password" ), "*****" );
        assert.equal( captured[1][3].date, date );
        assert.equal( captured[1][3].summary, "concise summary" );
        assert.equal( captured[1][3].circular, captured[1][3] );
        assert.equal( nested.user, user );
        assert.equal( captured[2][3], description );
        assert.equal( captured[3][3], "*****" );
        for( const entry of captured.slice( 4 ) ) {
            assert.equal( entry[4], description );
        }
    } finally {
        Object.assign( console, originalConsole );
    }

    user.pin.value = () => { throw new Error( "Password should not be read for logging" ); };
    assert.equal( user.pin.toString(), "*****" );
    assert.doesNotThrow( () => user.toString() );
} );

test( "sipX user profile and addresses survive REST and document record conversion", async () => {
    const configuration = new sipxConfiguration.SipxConfigurationManager( common.Targets.Development );
    const service = new database.GenericDatabaseService(
        { ...context, configuration }, undefined, { symmetricCipher: { isEncrypted: () => false } }
    );
    const manager = new sipxRestDatabase.SipxRestDatabaseManager( { baseUrl: "https://localhost" } );
    const factory = new database.GenericDatabaseFactory( database.DatabasePlatforms.Rest, "sipx", manager, service );
    const uri = "/rest/sipx/users/example";
    const user = factory.newDocumentFromUri( uri + "?name=sipxUser" );
    const address = {
        country: "US", street: "Example Street", city: "Example City", zip: "12345", state: "CA"
    };
    const profile = {
        userName: "example", authAccountName: "account", firstName: "Example", lastName: "User",
        jobTitle: "Engineer", jobDept: "Development", companyName: "Example Inc", assistantName: "Assistant",
        location: "Office", homeAddress: address, officeAddress: address, branchAddress: address,
        cellPhoneNumber: "100", homePhoneNumber: "101", assistantPhoneNumber: "102", faxNumber: "103",
        didNumber: "104", imId: "example", imDisplayName: "Example User", alternateImId: "alternate",
        emailAddress: "example@example.test", alternateEmailAddress: "alternate@example.test",
        emailAddressAliasesSet: ["alias@example.test"], emailAddressAliases: "alias@example.test",
        useBranchAddress: false, branchName: "Branch", manager: "Manager", salutation: "None",
        employeeId: "employee", twiterName: "social", linkedinName: "linkedin", facebookName: "facebook",
        xingName: "xing", timestamp: 1700000000123, avatar: "https://example.test/avatar",
        extAvatar: "https://example.test/external-avatar", useExtAvatar: false, enabled: true,
        ldapManaged: false, lastImportedDate: 1700000000456, disabledDate: 1700000000789,
        extAvatarSyncDate: 1700000000999, custom1: "one", custom2: "two", custom3: "three",
        userId: "42", salutationId: "None"
    };
    const response = {
        id: 42, userName: "example", firstName: "Example", lastName: "User", aliases: ["other"],
        sipPassword: "sip-secret", pintoken: "pin-token", voicemailPin: "voicemail-token",
        branchName: "Branch", notified: false, userProfile: {
            ...profile, homeAddress: { ...address, officeDesignation: "Suite 1" }
        },
        groups: [{ id: 13, name: "staff", description: "Staff", weight: 5, count: 2 }],
        permissions: ["Voicemail", "AutoAttendant"]
    };
    user.fromJson( JSON.stringify( response ) );
    const record = await user.toRecord( true );
    const restored = await factory.documentFromRecord( uri, record );
    const restoredProfile = restored.userProfile.subdocument();
    assert.equal( restored.email.value(), profile.emailAddress );
    assert.equal( restored.voicemailPin.value(), "voicemail-token" );
    assert.equal( restored.voicemailPin.textType, database.TextTypes.Password );
    assert.equal( restored.notified.value(), false );
    assert.equal( restored.branchName.value(), "Branch" );
    assert.deepEqual( restored.permissions.values(), response.permissions );
    assert.equal( restored.groups.referenceHandles().size, 1 );
    const group = Array.from( restored.groups.referenceHandles().values() )[0];
    assert.equal( group.documentReference.title, "staff" );
    assert.equal( factory.documentId( group.uri ), "13" );
    for( const [field, value] of Object.entries( profile ) ) {
        if( field.endsWith( "Address" ) && typeof value === "object" ) {
            const restoredAddress = restoredProfile[field].subdocument();
            assert.ok( restoredAddress instanceof database.AddressImpl );
            assert.equal( restoredAddress.country.type, database.PropertyTypes.Country );
            for( const [addressField, addressValue] of Object.entries( value ) ) {
                const propertyKey = { street: "address1", zip: "postCode" }[addressField] ?? addressField;
                assert.equal( restoredAddress[propertyKey].value(), addressValue );
            }
            assert.equal( restoredAddress.property( "officeDesignation" ), undefined );
        } else {
            assert.deepEqual( restoredProfile[field].value(), value, field );
        }
    }
    const outgoing = JSON.parse( await restored.toJson() );
    assert.deepEqual( outgoing.userProfile, profile );
    assert.equal( outgoing.voicemailPin, undefined );
    assert.equal( outgoing.permissions, undefined );
    assert.deepEqual( outgoing.groups, [{ name: "staff" }] );
    restoredProfile.jobTitle.setValue( "Updated" );
    restoredProfile.emailAddress.setValue( "updated@example.test" );
    const updated = JSON.parse( await restored.toJson() );
    assert.equal( updated.userProfile.jobTitle, "Updated" );
    assert.equal( updated.userProfile.emailAddress, "updated@example.test" );
    restored.email.setValue( "legacy@example.test" );
    assert.equal( JSON.parse( await restored.toJson() ).userProfile.emailAddress, "legacy@example.test" );
    restored.email.setValue( "roundtrip@example.test" );
    const updatedRecord = await restored.toRecord( true );
    const updatedUser = await factory.documentFromRecord( uri, updatedRecord );
    assert.equal( updatedUser.userProfile.subdocument().emailAddress.value(), "roundtrip@example.test" );
    assert.equal( JSON.parse( await updatedUser.toJson() ).userProfile.emailAddress, "roundtrip@example.test" );
    restored.fromJson( JSON.stringify( { id: 42, userName: "example", userProfile: null } ) );
    assert.equal( restoredProfile.jobTitle.value(), undefined );
    assert.equal( restoredProfile.homeAddress.subdocument().city.value(), undefined );
    assert.equal( restored.permissions.value(), undefined );
    assert.equal( restored.groups.referenceHandles().size, 0 );
    assert.throws( () => restored.fromJson( JSON.stringify( {
        id: 42, userName: "example", userProfile: { homeAddress: { city: 10 } }
    } ) ), /Invalid sipX user address field: city/ );
    assert.throws( () => restored.fromJson( JSON.stringify( {
        id: 42, userName: "example", userProfile: { enabled: "yes" }
    } ) ), /Invalid sipX user profile field: enabled/ );
    assert.throws( () => restored.fromJson( JSON.stringify( {
        id: 42, userName: "example", permissions: [42]
    } ) ), /Invalid sipX user permissions/ );
} );

test( "sipX REST operations use the configured methods, URLs and XML item tags", async () => {
    const originalFetch = globalThis.fetch;
    const configuration = new sipxConfiguration.SipxConfigurationManager( common.Targets.Development );
    const apiMap = structuredClone( configuration.config( "rest" ) );
    assert.equal( apiMap.collections.groups.operations.list.url, "/rest/user-group" );
    assert.deepEqual( apiMap.collections.settings.operations, {} );
    apiMap.collections.users.operations = {
        list: { method: "POST", url: "/mapped/users", format: "xml" },
        read: { method: "POST", url: "/mapped/users/{id}", format: "xml" },
        create: { method: "POST", url: "/mapped/create", format: "xml" },
        update: { method: "PATCH", url: "/mapped/users/{key}", format: "xml" },
        delete: { method: "DELETE", url: "/mapped/users/{id}", format: "xml" }
    };
    apiMap.collections.users.itemTag = "entry";
    const mappedConfiguration = {
        config: ( section, key ) => section === "rest" ? apiMap : configuration.config( section, key )
    };
    const databaseService = new database.GenericDatabaseService( {
        ...context,
        configuration
    } );
    await databaseService.start();
    const databaseManager = new sipxRestDatabase.SipxRestDatabaseManager( {
        baseUrl: "https://localhost", configurationManager: mappedConfiguration
    } );
    const databaseFactory = new database.GenericDatabaseFactory(
        database.DatabasePlatforms.Rest, sipxRestDatabase.sipxRestDatabaseName, databaseManager, databaseService
    );
    const users = databaseFactory.collectionDatabaseFromDocumentName( "sipxUser" );
    databaseManager.parseXmlToRecord = async ( uri, xml ) => ( {
        path: uri.endsWith( "/new" ) ? "/users/42" : uri, xml, uri
    } );
    databaseManager.recordToXml = ( _uri, record ) => record.xml;
    const requests = [];
    try {
        globalThis.fetch = async ( url, options ) => {
            requests.push( { url, ...options } );
            if( url.endsWith( "/mapped/users" ) ) {
                return new Response( "<entries><entry><id>42</id><userName>alice</userName></entry></entries>" );
            }
            return new Response( "<user><id>42</id><userName>alice</userName></user>" );
        };
        const records = await databaseManager.documentRecords( users );
        assert.deepEqual( [...records.keys()], ["/users/42"] );
        assert.match( records.get( "/users/42" ).xml, /^<entry>/ );
        const record = await databaseManager.readDocumentRecord( "/rest/sipx/users/42" );
        assert.ok( record );
        await databaseManager.createDocumentRecord( "/rest/sipx/users/42", record );
        await databaseManager.updateDocumentRecord( "/rest/sipx/users/42", record );
        assert.equal( await databaseManager.deleteDocumentRecord( "/rest/sipx/users/42" ), true );
        assert.deepEqual( requests.map( request => [request.method, request.url] ), [
            ["POST", "https://localhost/mapped/users"],
            ["POST", "https://localhost/mapped/users/42"],
            ["POST", "https://localhost/mapped/create"],
            ["PATCH", "https://localhost/mapped/users/42"],
            ["DELETE", "https://localhost/mapped/users/42"]
        ] );
        assert.match( requests[2].headers["Content-Type"], /xml/ );
        assert.match( requests[2].body, /<user>/ );

        requests.length = 0;
        await assert.rejects( databaseManager.deleteDocumentRecord( "/rest/sipx/missing/42" ), /No sipX REST API mapping/ );
        await assert.rejects( databaseManager.deleteDocumentRecord( "/rest/sipx/settings/42" ), /Unsupported sipX REST operation/ );
        assert.equal( requests.length, 0 );
    } finally {
        globalThis.fetch = originalFetch;
    }
} );

test( "sipX REST queries use a mapped filter and apply remaining filters locally", async () => {
    const originalFetch = globalThis.fetch;
    const configuration = new sipxConfiguration.SipxConfigurationManager( common.Targets.Development );
    const apiMap = structuredClone( configuration.config( "rest" ) );
    apiMap.collections.users.queries = { firstName: { url: "/query/{query}", format: "json" } };
    const mappedConfiguration = {
        config: ( section, key ) => section === "rest" ? apiMap : configuration.config( section, key )
    };
    const databaseService = new database.GenericDatabaseService(
        { ...context, configuration }, undefined,
        { symmetricCipher: { isEncrypted: () => false } }
    );
    await databaseService.start();
    const databaseManager = new sipxRestDatabase.SipxRestDatabaseManager( {
        baseUrl: "https://localhost", configurationManager: mappedConfiguration
    } );
    const databaseFactory = new database.GenericDatabaseFactory(
        database.DatabasePlatforms.Rest, sipxRestDatabase.sipxRestDatabaseName, databaseManager, databaseService
    );
    const users = databaseFactory.collectionDatabaseFromDocumentName( "sipxUser" );
    const requests = [];
    try {
        globalThis.fetch = async ( url, options ) => {
            requests.push( { url, options } );
            if( url.endsWith( "/api/users" ) ) {
                return Response.json( { users: [
                    { id: 42, userName: "alice+test", firstName: "Alice", lastName: "Example" },
                    { id: 43, userName: "bob", firstName: "Bob", lastName: "Bob" }
                ] } );
            }
            if( url.endsWith( "/missing" ) ) {
                return new Response( null, { status: 404 } );
            }
            return Response.json( {
                id: 42, userName: "alice+test", firstName: "Alice", lastName: "Example",
                aliases: ["other"], groups: [{ id: 13, name: "staff" }],
                userProfile: { emailAddress: "alice@example.test" }
            } );
        };
        const filter = ( property, value, comparator = database.Comparators.Equal ) => ( { property, comparator, value } );
        let records = await databaseManager.documentRecords( users, [
            filter( "firstName", "Alice" ), filter( "lastName", "Example" )
        ] );
        assert.deepEqual( [...records.keys()], ["/rest/sipx/users/alice+test"] );
        assert.equal( requests[0].url, "https://localhost/query/Alice" );
        assert.equal( requests[0].options.headers.Accept, "application/json" );
        const user = await databaseFactory.documentFromRecord( [...records.keys()][0], { ...[...records.values()][0] } );
        assert.equal( user.id.value(), "alice+test" );
        assert.equal( user.sipxId.value(), "42" );
        assert.equal( user.email.value(), "alice@example.test" );
        assert.deepEqual( user.aliases.values(), ["other"] );
        assert.equal( user.groups.referenceHandles().size, 1 );
        assert.ok( user.groups.referenceHandles().has( "/rest/sipx/groups/13" ) );
        assert.deepEqual( user.ownerIds(), [] );
        assert.equal( user.ownerPaths(), undefined );
        const nestedGroups = databaseFactory.collectionDatabaseFromCollectionName( "groups", user );
        const nestedGroup = nestedGroups.newDocument( "/rest/sipx/users/alice+test/groups/13" );
        assert.deepEqual( nestedGroup.ownerIds(), ["alice+test"] );
        assert.deepEqual( nestedGroup.ownerPaths(), ["/rest/sipx/users/alice+test"] );
        databaseManager.authorize = () => true;
        const queriedUser = await databaseManager.documentWithProperty( users, "firstName", "Alice" );
        assert.equal( queriedUser?.id.value(), "alice+test" );
        assert.equal( queriedUser?.sipxId.value(), "42" );
        assert.equal( (await databaseManager.documentRecords( users, [
            filter( "firstName", "Alice" ), filter( "lastName", "Bob" )
        ] )).size, 0 );
        assert.equal( (await databaseManager.documentRecords( users, [filter( "firstName", "other" )] )).size, 0 );
        assert.equal( (await databaseManager.documentRecords( users, [filter( "firstName", "missing" )] )).size, 0 );
        records = await databaseManager.documentRecords( users, [
            filter( "lastName", "Example" )
        ] );
        assert.deepEqual( [...records.keys()], ["/rest/sipx/users/alice+test"] );
        assert.equal( requests.at( -1 ).url, "https://localhost/api/users" );
        const requestCount = requests.length;
        await assert.rejects( databaseManager.documentRecords( users, [filter( "unknown", "value" )] ),
            /Unsupported sipX REST filter property/ );
        await assert.rejects( databaseManager.documentRecords( users, [filter( "firstName", "value", database.Comparators.In )] ),
            /Unsupported sipX REST filter comparator/ );
        assert.equal( requests.length, requestCount );
        globalThis.fetch = async () => Response.json( { users: [
            { id: 42, userName: "alice+test" }, { id: 43, userName: "someone-else" }
        ] } );
        records = await databaseManager.documentRecords( users, [filter( "lastName", "Example" )] );
        assert.equal( records.size, 0 );
        globalThis.fetch = async () => Response.json( { userName: "alice+test" } );
        await assert.rejects( databaseManager.documentRecords( users, [filter( "firstName", "Alice" )] ),
            /missing numeric ID/ );
        globalThis.fetch = async () => Response.json( { users: [] } );
        assert.equal( (await databaseManager.documentRecords( users, [filter( "lastName", "Alice" )] )).size, 0 );
    } finally {
        globalThis.fetch = originalFetch;
    }
} );

test( "sipX REST operation formats independently select JSON and XML", async () => {
    const originalFetch = globalThis.fetch;
    const configuration = new sipxConfiguration.SipxConfigurationManager( common.Targets.Development );
    const apiMap = structuredClone( configuration.config( "rest" ) );
    apiMap.collections.users.operations = {
        list: { method: "GET", url: "/json/users", format: "json" },
        read: { method: "GET", url: "/json/users/{id}", format: "json" },
        create: { method: "POST", url: "/json/users", format: "json" },
        update: { method: "PUT", url: "/json/users/{id}", format: "json" },
        delete: { method: "DELETE", url: "/json/users/{id}", format: "json" }
    };
    apiMap.collections.users.itemTag = "user";
    apiMap.collections.users.queries = { firstName: { url: "/xml/users/{query}", format: "xml" } };
    const mappedConfiguration = {
        config: ( section, key ) => section === "rest" ? apiMap : configuration.config( section, key )
    };
    const databaseService = new database.GenericDatabaseService(
        { ...context, configuration }, undefined, { symmetricCipher: { isEncrypted: () => false } }
    );
    await databaseService.start();
    const databaseManager = new sipxRestDatabase.SipxRestDatabaseManager( {
        baseUrl: "https://localhost", configurationManager: mappedConfiguration
    } );
    const databaseFactory = new database.GenericDatabaseFactory(
        database.DatabasePlatforms.Rest, sipxRestDatabase.sipxRestDatabaseName, databaseManager, databaseService
    );
    const users = databaseFactory.collectionDatabaseFromDocumentName( "sipxUser" );
    const requests = [];
    try {
        globalThis.fetch = async ( url, options ) => {
            requests.push( { url, options } );
            if( url.startsWith( "https://localhost/xml/" ) ) {
                return new Response( "<user><users><user><id>42</id><userName>alice</userName><firstName>Alice</firstName></user></users></user>" );
            }
            if( options.method === "GET" ) {
                const user = { id: 42, userName: "alice", firstName: "Alice" };
                return Response.json( url.endsWith( "/users" ) ? { users: [user] } : user );
            }
            return new Response( null, { status: 204 } );
        };
        const records = await databaseManager.documentRecords( users );
        const uri = "/rest/sipx/users/alice";
        assert.deepEqual( [...records.keys()], [uri] );
        assert.equal( requests[0].options.headers.Accept, "application/json" );
        const record = await databaseManager.readDocumentRecord( uri );
        assert.equal( record.sipxId, "42" );
        await databaseManager.createDocumentRecord( uri, record );
        await databaseManager.updateDocumentRecord( uri, record );
        assert.equal( requests[2].options.headers["Content-Type"], "application/json" );
        assert.equal( JSON.parse( requests[2].options.body ).userName, "alice" );
        assert.equal( requests[3].options.headers["Content-Type"], "application/json" );
        const queryRecords = await databaseManager.documentRecords( users, [{
            property: "firstName", comparator: database.Comparators.Equal, value: "Alice"
        }] );
        assert.deepEqual( [...queryRecords.keys()], [uri] );
        assert.equal( requests[4].url, "https://localhost/xml/users/Alice" );
        assert.equal( requests[4].options.headers.Accept, "application/xml" );
        await assert.rejects( databaseManager.parseDocumentToRecord( uri, "{", "json" ) );
        await assert.rejects( databaseManager.parseDocumentToRecord( uri, "{}", "text" ),
            /Unsupported sipX REST document format/ );
        const failingDocument = databaseFactory.newDocumentFromUri( uri );
        failingDocument.toRecord = async () => { throw new Error( "record conversion failed" ); };
        const originalNewDocumentFromUri = databaseFactory.newDocumentFromUri;
        databaseFactory.newDocumentFromUri = () => failingDocument;
        try {
            await assert.rejects( databaseManager.parseDocumentToRecord(
                uri, JSON.stringify( { id: 42, userName: "alice" } ), "json"
            ), /record conversion failed/ );
        } finally {
            databaseFactory.newDocumentFromUri = originalNewDocumentFromUri;
        }
        apiMap.collections.users.operations.read.format = "text";
        await assert.rejects( databaseManager.readDocumentRecord( uri ), /Unsupported sipX REST document format/ );
    } finally {
        globalThis.fetch = originalFetch;
    }
} );

test( "authentication reads the canonical username before establishing the session", async () => {
    const originalFetch = globalThis.fetch;
    const configuration = new sipxConfiguration.SipxConfigurationManager( common.Targets.Development );
    const configuredContext = {
        ...context,
        configuration: {
            config: ( section, key ) => section === "authentication" ?
                context.configuration.config( section, key ) : configuration.config( section, key )
        }
    };
    const securityFactory = new common.ServiceFactory();
    const sessions = new sessionManager.GenericSessionManager(
        securityService => new class extends database.GenericDatabaseService {
            async onStart() {
                await super.onStart();
                const manager = new sipxRestDatabase.SipxRestDatabaseManager( { baseUrl: "https://localhost" } );
                await this.addDatabaseFactory( new database.GenericDatabaseFactory(
                    database.DatabasePlatforms.Rest, "sipx", manager, this
                ) );
            }
        }( configuredContext, undefined, securityService ),
        () => ( { start: async () => {}, stop: async () => {}, symmetricCipher: { isEncrypted: () => false } } ),
        () => database.databaseServiceFactory,
        () => securityFactory
    );
    const requests = [];
    const privilegedService = new database.GenericDatabaseService(
        configuredContext, undefined, { symmetricCipher: { isEncrypted: () => false } }
    );
    try {
        const privilegedManager = new sipxRestDatabase.SipxRestDatabaseManager( { baseUrl: "https://localhost" } );
        const privilegedFactory = new database.GenericDatabaseFactory(
            database.DatabasePlatforms.Rest, "sipx", privilegedManager, privilegedService
        );
        await privilegedService.addDatabaseFactory( privilegedFactory );
        const systemUser = privilegedFactory.collectionDatabaseFromDocumentName( "sipxUser" )
            .newDocument( "/rest/sipx/users/system" );
        systemUser.authorizations.unshift( { namespace: "**", authorizationTypes: ["all"] } );
        await privilegedService.setAuthorizedEntity( systemUser );
        await database.databaseServiceFactory.add( common.AllSessions, privilegedService );
        globalThis.fetch = async url => {
            requests.push( url );
            if( url.endsWith( "/missing" ) ) {
                return new Response( null, { status: 404 } );
            }
            if( url.endsWith( "/bob" ) ) {
                return Response.json( { id: 43, userName: "bob", pintoken: "5678", sipPassword: "bob-secret" } );
            }
            return Response.json( { id: 42, userName: "alice", pintoken: "1234", sipPassword: "sip-secret" } );
        };
        const login = async ( clientSessionId, username, password ) =>
            new sipxAuthenticate.SipxAuthenticate( {
                clientSessionId, authenticationMethod: "basic", credentials: { username, password },
                sessionManager: sessions
            } ).execute();
        const result = await login( "client", "alice", "1234" );
        assert.equal( result.authentication.authId, "alice" );
        assert.deepEqual( result.authentication, {
            claims: new Map(), authenticationMethod: "basic", authorizedEntityType: "user",
            authorizedEntityCollectionName: "users", authId: "alice",
            pinRequired: false, magicLinkRequired: false
        } );
        result.authentication.claims.set( "role", { key: "role", value: "user" } );
        assert.equal( (await sessions.authentication( result.sessionId )).claims.has( "role" ), false );
        assert.equal( requests[0], "https://localhost/api/users/alice" );
        assert.equal( sessions.databaseService( result.sessionId ).authorizedEntity().sipxId.value(), "42" );
        assert.equal( sessions.databaseService( result.sessionId ).authorizedEntity().databaseFactory(),
            sessions.databaseService( result.sessionId ).databaseFactory( database.DatabasePlatforms.Rest, "sipx" ) );
        assert.notEqual( sessions.databaseService( result.sessionId ).authorizedEntity().databaseFactory(), privilegedFactory );
        assert.equal( sessions.databaseService( result.sessionId ).authorizedEntity().sipPassword.value(), "sip-secret" );
        assert.equal( sessions.databaseService( result.sessionId ).authorizedEntity()
            .isAuthorized( "read", ":rest:sipx:users:alice" ), true );
        assert.equal( sessions.databaseService( result.sessionId ).authorizedEntity()
            .isAuthorized( "read", ":rest:sipx:users:bob" ), false );
        assert.equal( sessions.databaseService( result.sessionId ).authorizedEntity()
            .isAuthorized( "update", ":rest:sipx:users:alice" ), false );
        await assert.rejects( sessions.authenticate( result.sessionId, result.authentication,
            sessions.databaseService( result.sessionId ).authorizedEntity() ), /already authenticated/ );
        const bob = await login( "bob-client", "bob", "5678" );
        const adapter = new restDatabaseAdapter.AbstractServerRestDatabaseAdapter(
            clientSessionId => sessions.serverSessionIdForClient( clientSessionId ),
            sessionId => sessions.authentication( sessionId )
        );
        const read = async ( clientSessionId, username ) => {
            const response = { statusCode: 0, setHeader: () => {}, end: body => { response.body = body; } };
            await adapter.handleRequest( {
                request: { url: "/rest/sipx/users/" + username, method: "GET",
                    headers: { cookie: "sipxapp_session=" + clientSessionId } },
                response
            } );
            return response;
        };
        const [aliceRead, bobRead, aliceDenied, bobDenied] = await Promise.all( [
            read( "client", "alice" ), read( "bob-client", "bob" ),
            read( "client", "bob" ), read( "bob-client", "alice" )
        ] );
        assert.equal( aliceRead.statusCode, 200 );
        assert.equal( JSON.parse( aliceRead.body ).sipPassword, "sip-secret" );
        assert.equal( bobRead.statusCode, 200 );
        assert.equal( JSON.parse( bobRead.body ).sipPassword, "bob-secret" );
        assert.equal( aliceDenied.statusCode, 403 );
        assert.equal( bobDenied.statusCode, 403 );
        const anonymousRead = await read( common.AllSessions, "alice" );
        assert.equal( anonymousRead.statusCode, 403 );
        const aliceDatabaseService = sessions.databaseService( result.sessionId );
        await sessions.removeSession( result.sessionId );
        assert.equal( aliceDatabaseService.authorizedEntity(), undefined );
        assert.equal( database.databaseServiceFactory.get( result.sessionId ), undefined );
        assert.equal( sessions.databaseService( bob.sessionId ).authorizedEntity()
            .isAuthorized( "read", ":rest:sipx:users:bob" ), true );
        for( const [clientId, username, password] of [
            ["wrong", "alice", "wrong"], ["empty", "alice", ""],
            ["absent", "missing", "1234"], ["alias", "alias", "1234"],
            ["path", "../alice", "1234"]
        ] ) {
            assert.equal( (await login( clientId, username, password )).authentication, undefined );
            assert.equal( sessions.serverSessionIdForClient( clientId ), undefined );
        }
    } finally {
        await sessions.clear();
        database.databaseServiceFactory.remove( common.AllSessions );
        await privilegedService.stop();
        globalThis.fetch = originalFetch;
    }
} );

test( "client loads its own user using the login grant and rejects another user", async () => {
    const originalFetch = globalThis.fetch;
    const sessionId = "client-user-test";
    const configuration = new sipxConfiguration.SipxConfigurationManager( common.Targets.Development );
    const databaseService = new database.GenericDatabaseService(
        { ...context, configuration }, undefined, { symmetricCipher: { isEncrypted: () => false } }
    );
    const manager = new sipxRestDatabase.SipxRestDatabaseManager( { baseUrl: "https://localhost" } );
    const factory = new database.GenericDatabaseFactory(
        database.DatabasePlatforms.Rest, "sipx", manager, databaseService
    );
    await databaseService.addDatabaseFactory( factory );
    const authenticationService = new client.SipxClientAuthenticationService( context, "https://localhost" );
    const application = {
        sessionId,
        setAuthorizedEntity: entity => { application.authorizedEntity = entity; }
    };
    const requests = [];
    try {
        globalThis.fetch = async ( url, options ) => {
            requests.push( url );
            if( url.endsWith( "/authentication/session" ) ) {
                return new Response( null, { status: 401 } );
            }
            if( url.includes( "/authentication/" ) ) {
                return Response.json( {
                    claims: { role: { key: "role", value: "user" } }, authenticationMethod: "basic", authorizedEntityType: "user",
                    authorizedEntityCollectionName: "users", authId: "alice",
                    pinRequired: false, magicLinkRequired: false
                } );
            }
            assert.equal( options.method, "GET" );
            assert.equal( databaseService.authorizedEntity()?.id.value(), "alice" );
            assert.equal( databaseService.authorizedEntity().isAuthorized( "read", ":rest:sipx:users:alice" ), true );
            return Response.json( { id: 42, userName: "alice", pintoken: "1234", sipPassword: "sip-secret" } );
        };
        await database.databaseServiceFactory.add( sessionId, databaseService );
        await authentication.authenticationServiceFactory.add( sessionId, authenticationService );
        await authenticationService.login( "basic", { username: "alice", password: "1234" }, async () => {}, sessionId );
        assert.deepEqual( authenticationService.authentication().claims.get( "role" ), { key: "role", value: "user" } );
        const action = new loadAuthorizedEntity.LoadAuthorizedEntity( application, authenticationService.authentication() );
        await action.start();
        await action.signal( "load", undefined );
        assert.equal( action.currentStateName(), "Finish", action.error()?.message );
        assert.equal( databaseService.authorizedEntity(), application.authorizedEntity );
        assert.equal( application.authorizedEntity.id.value(), "alice" );
        assert.equal( application.authorizedEntity.pin.value(), "1234" );
        assert.equal( application.authorizedEntity.sipPassword.value(), "sip-secret" );
        const otherUser = factory.newDocumentFromUri( "/rest/sipx/users/bob" );
        await assert.rejects( otherUser.read(), /permissionDenied/ );
        assert.equal( requests.filter( url => url.endsWith( "/api/users/bob" ) ).length, 0 );
        const invalidAuthentication = { ...authenticationService.authentication(), authId: "new" };
        const invalidAction = new loadAuthorizedEntity.LoadAuthorizedEntity( application, invalidAuthentication );
        await invalidAction.start();
        await invalidAction.signal( "load", undefined );
        assert.equal( invalidAction.currentStateName(), "Failed" );
        assert.equal( databaseService.authorizedEntity(), application.authorizedEntity );
        assert.equal( requests.some( url => url.endsWith( "/api/users/new" ) ), false );
        globalThis.fetch = async () => new Response( null, { status: 404 } );
        const failingAction = new loadAuthorizedEntity.LoadAuthorizedEntity( application, authenticationService.authentication() );
        await failingAction.start();
        await failingAction.signal( "load", undefined );
        assert.equal( failingAction.currentStateName(), "Failed" );
        assert.equal( databaseService.authorizedEntity(), undefined );
        assert.equal( application.authorizedEntity, undefined );
    } finally {
        authentication.authenticationServiceFactory.remove( sessionId );
        database.databaseServiceFactory.remove( sessionId );
        globalThis.fetch = originalFetch;
    }
} );

test( "REST login and session responses serialize the authentication shape", async () => {
    const authenticationResult = {
        claims: new Map( [["role", { key: "role", value: "user" }]] ), authenticationMethod: "basic",
        authorizedEntityType: "user", authorizedEntityCollectionName: "users",
        authId: "alice", pinRequired: false, magicLinkRequired: false
    };
    const expected = { ...authenticationResult, claims: { role: { key: "role", value: "user" } } };
    const response = () => ({
        statusCode: 0,
        setHeader: () => {},
        end( body ) { this.body = body; this.writableEnded = true; }
    });
    const request = Readable.from( [JSON.stringify( {
        authenticationMethod: "basic", authenticationCredentials: { username: "alice", password: "1234" },
        clientSessionId: "client"
    } )] );
    Object.assign( request, { url: "/authentication/login", method: "POST", headers: {}, socket: {} } );
    const loginResponse = response();
    const adapter = new restAuthenticationAdapter.ServerRestAuthenticationAdapter( "/api", {
        login: async ( _method, _credentials, onNotify ) => onNotify( authenticationResult, "server" )
    } );
    await adapter.handleRequest( { request, response: loginResponse } );
    assert.equal( loginResponse.statusCode, 200 );
    assert.deepEqual( JSON.parse( loginResponse.body ), expected );

    const sessionResponse = response();
    const sessions = {
        serverSessionIdForClient: () => "server",
        authentication: async () => authenticationResult
    };
    await new routeRequest.RouteRequestAction( {
        request: { url: "/api/authentication/session", method: "GET", headers: { cookie: "sipxapp_session=client" } },
        response: sessionResponse
    }, "/api", sessions ).execute();
    assert.equal( sessionResponse.statusCode, 200 );
    assert.deepEqual( JSON.parse( sessionResponse.body ), expected );
} );

test( "REST database rejects requests without a session", async () => {
    const response = {
        statusCode: 0,
        setHeader: () => {},
        end: body => { response.body = body; }
    };
    const adapter = new restDatabaseAdapter.AbstractServerRestDatabaseAdapter(
        () => undefined, async () => undefined
    );
    await adapter.handleRequest( {
        request: { url: "/rest/sipx/users/example", method: "GET", headers: {} },
        response
    } );
    assert.equal( response.statusCode, 403 );
} );

test( "REST collection action reads documents and serializes them", async () => {
    const sessionId = "rest-collection-action-session";
    const filters = [{ property: "name", comparator: "equal", value: "Alice" }];
    const record = { path: "/rest/sipx/users/alice", firstName: "Alice" };
    const collection = {
        documents: async receivedFilters => {
            assert.equal( receivedFilters, filters );
            return new Map( [["document-key", { toRecord: async () => record }]] );
        }
    };
    const factory = { databaseFromUri: () => collection };
    const service = {
        start: async () => {},
        databaseFactory: () => ({ databaseManager: { databaseFactory: () => factory } })
    };
    await database.databaseServiceFactory.add( sessionId, service );
    try {
        const action = new documentRecordsAction.DocumentRecordsAction( {
            sessionId, databasePlatform: database.DatabasePlatforms.Rest, databaseName: "sipx",
            uri: "/rest/sipx/users", databaseFilters: filters
        } );
        assert.deepEqual( await action.execute(), new Map( [["document-key", record]] ) );
    } finally {
        database.databaseServiceFactory.remove( sessionId );
    }
} );

test( "REST record actions use document authorization and pass filters to the backend", async () => {
    const sessionId = "rest-record-action-session";
    const entity = createAuthorizedEntity();
    const factory = entity.databaseFactory();
    const manager = factory.databaseManager;
    const service = factory.databaseService;
    const collectionPath = "/rest/sipx/users";
    const documentPath = collectionPath + "/charlie";
    const records = new Map();
    const operations = [];
    entity.authorizations.push( { namespace: ":rest:sipx:users", authorizationTypes: ["create", "update", "delete", "list", "read"] } );
    manager.readDocumentRecord = async uri => {
        operations.push( ["read", uri] );
        const record = records.get( uri.split( "?" )[0] );
        return record == null ? undefined : { ...record };
    };
    manager.createDocumentRecord = async ( uri, record ) => {
        operations.push( ["create", uri] );
        records.set( uri.split( "?" )[0], { ...record } );
    };
    manager.updateDocumentRecord = async ( uri, record ) => {
        operations.push( ["update", uri] );
        records.set( uri.split( "?" )[0], { ...record } );
    };
    manager.deleteDocumentRecord = async uri => {
        operations.push( ["delete", uri] );
        return records.delete( uri.split( "?" )[0] );
    };
    manager.newDocumentRecordId = async () => "generated";
    manager.documentRecords = async ( collection, filters ) => {
        operations.push( ["list", collection.path(), filters] );
        return new Map( Array.from( records, ([path, record]) => [path, { ...record }] ) );
    };
    await service.addDatabaseFactory( factory );
    await service.setAuthorizedEntity( entity );
    await database.databaseServiceFactory.add( sessionId, service );
    const parameters = { sessionId, databasePlatform: database.DatabasePlatforms.Rest, databaseName: "sipx", uri: documentPath };
    try {
        const newRecord = await new readDocumentRecordAction.ReadDocumentRecordAction( { ...parameters, uri: collectionPath + "/new" } ).execute();
        assert.equal( newRecord.path, collectionPath + "/generated" );
        const record = { path: documentPath, firstName: "Charlie" };
        assert.deepEqual( await new createDocumentRecordAction.CreateDocumentRecordAction( { ...parameters, documentRecord: record } ).execute(), record );
        assert.equal( records.get( documentPath ).firstName, "Charlie" );
        assert.equal( record.path, documentPath );
        entity.authorizations[0].authorizationTypes = ["write"];
        const updatedRecord = { ...records.get( documentPath ), firstName: "Charles" };
        await new updateDocumentRecordAction.UpdateDocumentRecordAction( { ...parameters, documentRecord: updatedRecord } ).execute();
        assert.equal( records.get( documentPath ).firstName, "Charles" );
        entity.authorizations[0].authorizationTypes = ["list", "read"];
        const filters = [{ property: "firstName", comparator: "equal", value: "Charles" }];
        const listed = await new documentRecordsAction.DocumentRecordsAction( { ...parameters, uri: collectionPath, databaseFilters: filters } ).execute();
        assert.equal( listed.get( documentPath ).firstName, "Charles" );
        assert.deepEqual( operations.find( operation => operation[0] === "list" )[2], filters );
        records.set( documentPath, { ...records.get( documentPath ), path: collectionPath + "/other" } );
        await assert.rejects( new documentRecordsAction.DocumentRecordsAction( { ...parameters, uri: collectionPath } ).execute(), /path does not match/ );
        records.get( documentPath ).path = documentPath;
        const collection = factory.collectionFromUri( documentPath );
        const cachedDocument = factory.newDocumentFromUri( documentPath );
        database.CollectionDatabaseImpl._monitorCaches.set( collection.uri(), new Map( [[documentPath, cachedDocument]] ) );
        entity.authorizations[0].authorizationTypes = ["delete"];
        try {
            await assert.rejects( factory.documentFromUri( documentPath ), database.DatabasePermissionDeniedError );
        } finally {
            database.CollectionDatabaseImpl._monitorCaches.delete( collection.uri() );
        }
        await assert.rejects( new readDocumentRecordAction.ReadDocumentRecordAction( { ...parameters, uri: collectionPath + "/new" } ).execute(), /permissionDenied/ );
        await assert.rejects( new updateDocumentRecordAction.UpdateDocumentRecordAction( {
            ...parameters, documentRecord: { ...updatedRecord, firstName: "Denied" }
        } ).execute(), /permissionDenied/ );
        await assert.rejects( new documentRecordsAction.DocumentRecordsAction( { ...parameters, uri: collectionPath } ).execute(), /permissionDenied/ );
        assert.equal( await new deleteDocumentRecordAction.DeleteDocumentRecordAction( parameters ).execute(), true );
        assert.equal( await new deleteDocumentRecordAction.DeleteDocumentRecordAction( parameters ).execute(), false );
        await assert.rejects( new createDocumentRecordAction.CreateDocumentRecordAction( { ...parameters, documentRecord: record } ).execute(), /permissionDenied/ );
    } finally {
        database.databaseServiceFactory.remove( sessionId );
    }
} );

test( "configured sipX user rules deny self profile writes", async () => {
    const configuration = new sipxConfiguration.SipxConfigurationManager( common.Targets.Development );
    const service = new database.GenericDatabaseService(
        { ...context, configuration }, undefined, { symmetricCipher: { isEncrypted: () => false } }
    );
    const manager = new sipxRestDatabase.SipxRestDatabaseManager( { baseUrl: "https://localhost" } );
    const factory = new database.GenericDatabaseFactory( database.DatabasePlatforms.Rest, "sipx", manager, service );
    const collection = factory.collectionDatabaseFromDocumentName( "sipxUser" );
    const alice = collection.newDocument( "/rest/sipx/users/alice" );
    alice.userProfile.subdocument().jobTitle.setValue( "Engineer" );
    const record = await alice.toRecord( true );
    let writes = 0;
    manager.readDocumentRecord = async () => structuredClone( record );
    manager.updateDocumentRecord = async () => { writes++; };
    await service.setAuthorizedEntity( alice );
    const document = () => {
        const result = collection.newDocument( "/rest/sipx/users/alice" );
        result.fromRecord( structuredClone( record ) );
        return result;
    };
    const updated = document();
    updated.userProfile.subdocument().jobTitle.setValue( "Architect" );
    await assert.rejects( updated.update( true ), database.DatabasePermissionDeniedError );
    const address = document();
    address.userProfile.subdocument().officeAddress.subdocument().city.setValue( "Example" );
    await assert.rejects( address.update( true ), database.DatabasePermissionDeniedError );
    const denied = document();
    denied.permissions.setValue( ["Admin"] );
    await assert.rejects( denied.update( true ), database.DatabasePermissionDeniedError );
    assert.equal( record.permissions, undefined );
    const other = collection.newDocument( "/rest/sipx/users/bob" );
    other.fromRecord( structuredClone( record ) );
    other.userProfile.subdocument().jobTitle.setValue( "Other" );
    await assert.rejects( other.update( true ), database.DatabasePermissionDeniedError );
    assert.equal( writes, 0 );
} );

test( "document and property updates authorize actual changed properties", async () => {
    const entity = createAuthorizedEntity();
    const factory = entity.databaseFactory();
    const manager = factory.databaseManager;
    const service = factory.databaseService;
    const collection = factory.collectionDatabaseFromDocumentName( "sipxUser" );
    const path = "/rest/sipx/users/alice";
    const original = collection.newDocument( path );
    original.firstName.setValue( "Alice" );
    original.userProfile.subdocument().jobTitle.setValue( "Engineer" );
    let record = await original.toRecord( true );
    let reads = 0;
    let writes = 0;
    manager.readDocumentRecord = async () => { reads++; return structuredClone( record ); };
    manager.updateDocumentRecord = async ( _uri, updated ) => { writes++; record = structuredClone( updated ); };
    await service.setAuthorizedEntity( entity );
    entity.authorizations.push(
        { namespace: ":rest:sipx:users:alice:firstName", authorizationTypes: ["update"] },
        { namespace: ":rest:sipx:users:alice:userProfile:jobTitle", authorizationTypes: ["read", "write"] },
        { namespace: ":rest:sipx:users:alice", authorizationTypes: ["read"] }
    );
    const document = () => {
        const value = collection.newDocument( path );
        value.fromRecord( structuredClone( record ) );
        return value;
    };
    const changed = document();
    changed.fromRecord( { ...structuredClone( record ), firstName: "Alicia" } );
    assert.equal( changed.firstName.isChanged(), false );
    await changed.update( true );
    assert.equal( record.firstName, "Alicia" );
    assert.equal( reads, 1 );
    assert.equal( writes, 1 );

    const cannotRemove = document();
    cannotRemove.firstName.setValue( undefined );
    await assert.rejects( cannotRemove.update( true ), error =>
        error instanceof database.DatabasePermissionDeniedError &&
        error.authorizationType === "delete" && error.databaseEntity.key() === "firstName"
    );
    assert.equal( writes, 1 );

    const mixed = document();
    mixed.firstName.setValue( "Allowed" );
    mixed.permissions.setValue( ["Admin"] );
    await assert.rejects( mixed.update( true ), database.DatabasePermissionDeniedError );
    assert.equal( record.firstName, "Alicia" );
    assert.equal( writes, 1 );
    const untracked = document();
    untracked.sipxId.setValue( "999" );
    await assert.rejects( untracked.update( true ), database.DatabasePermissionDeniedError );
    assert.equal( writes, 1 );

    const denied = document();
    denied.permissions.setValue( ["Admin"] );
    await assert.rejects( denied.update( true ), error =>
        error instanceof database.DatabasePermissionDeniedError &&
        error.authorizationType === "create" && error.databaseEntity.key() === "permissions"
    );
    assert.equal( writes, 1 );

    const nested = document();
    nested.userProfile.subdocument().jobTitle.setValue( "Architect" );
    await nested.update( true );
    assert.equal( record.userProfile.jobTitle, "Architect" );
    const withoutTitle = document();
    withoutTitle.userProfile.subdocument().jobTitle.setValue( undefined );
    await withoutTitle.update( true );
    assert.equal( record.userProfile.jobTitle, undefined );
    const newTitle = document();
    newTitle.userProfile.subdocument().jobTitle.setValue( "Developer" );
    await newTitle.update( true );
    assert.equal( record.userProfile.jobTitle, "Developer" );

    const noChange = document();
    const beforeNoChange = writes;
    await noChange.update( true );
    assert.equal( writes, beforeNoChange );
    const title = document().userProfile.subdocument().jobTitle;
    title.setValue( "Tester" );
    await collection.updateProperty( path, title );
    assert.equal( record.userProfile.jobTitle, "Tester" );
    await collection.removeProperty( path, title );
    assert.equal( record.userProfile.jobTitle, undefined );
    await collection.addProperty( path, title );
    assert.equal( record.userProfile.jobTitle, "Tester" );
    title.setValue( undefined );
    await collection.updateProperty( path, title );
    assert.equal( record.userProfile.jobTitle, undefined );
    const readTitle = document().userProfile.subdocument().jobTitle;
    await collection.readProperty( path, readTitle );
    assert.equal( readTitle.value(), undefined );
    const forbiddenProperty = document().permissions;
    forbiddenProperty.setValue( ["Admin"] );
    await assert.rejects( collection.addProperty( path, forbiddenProperty ), error =>
        error instanceof database.DatabasePermissionDeniedError && error.authorizationType === "create"
    );
    entity.authorizations.unshift( {
        namespace: ":rest:sipx:users:alice:permissions", authorizationTypes: []
    } );
    await assert.rejects( collection.readProperty( path, forbiddenProperty ), error =>
        error instanceof database.DatabasePermissionDeniedError && error.authorizationType === "read"
    );
    const other = collection.newDocument( "/rest/sipx/users/bob" );
    await assert.rejects( collection.updateProperty( path, other.firstName ), /does not belong/ );
} );

test( "re-encrypting unchanged properties does not require write authorization", async () => {
    const entity = createAuthorizedEntity();
    const factory = entity.databaseFactory();
    const manager = factory.databaseManager;
    const service = factory.databaseService;
    const collection = factory.collectionDatabaseFromDocumentName( "sipxUser" );
    let encryptionCounter = 0;
    service.securityService.symmetricCipher = {
        isEncrypted: value => typeof value === "string" && value.startsWith( "encrypted:" ),
        encrypt: value => value == null ? undefined : "encrypted:" + (++encryptionCounter) + ":" + JSON.stringify( value ),
        decrypt: value => JSON.parse( value.slice( value.indexOf( ":", 10 ) + 1 ) )
    };
    manager.clientEncryption = true;
    collection.encrypted = true;
    const path = "/rest/sipx/users/alice";
    const original = collection.newDocument( path );
    original.firstName.setValue( "Alice" );
    const record = await original.toRecord( true );
    let writes = 0;
    manager.readDocumentRecord = async () => structuredClone( record );
    manager.updateDocumentRecord = async () => { writes++; };
    entity.authorizations.push( { namespace: ":rest:sipx:users:alice", authorizationTypes: ["read"] } );
    await service.setAuthorizedEntity( entity );
    const restored = collection.newDocument( path );
    restored.fromRecord( structuredClone( record ) );
    assert.equal( restored.firstName.value(), "Alice" );
    await restored.update( true );
    assert.equal( writes, 0 );
    await collection.updateProperty( path, restored.firstName );
    assert.equal( writes, 0 );
    restored.firstName.setValue( "Changed" );
    await assert.rejects( restored.update( true ), error =>
        error instanceof database.DatabasePermissionDeniedError && error.authorizationType === "update"
    );
    assert.equal( writes, 0 );
} );

test( "REST database returns 403 when a session disappears after filtering", async () => {
    const sessionId = "disappearing-session";
    const factory = {
        uriToPath: uri => uri.split( "?" )[0],
        databaseFromUri: () => {
            database.databaseServiceFactory.remove( sessionId );
            return {};
        }
    };
    const service = {
        start: async () => {},
        authorizedEntity: () => ( {} ),
        databaseFactory: () => factory
    };
    const response = {
        statusCode: 0,
        setHeader: () => {},
        end: body => { response.body = body; }
    };
    await database.databaseServiceFactory.add( sessionId, service );
    try {
        const adapter = new restDatabaseAdapter.AbstractServerRestDatabaseAdapter(
            () => sessionId, async () => ( {} )
        );
        await adapter.handleRequest( {
            request: { url: "/rest/sipx/users/example", method: "GET", headers: { cookie: "sipxapp_session=client" } },
            response
        } );
        assert.equal( response.statusCode, 403 );
        assert.equal( response.body, undefined );
    } finally {
        database.databaseServiceFactory.remove( sessionId );
    }
} );

test( "REST database returns 500 for an unrelated error in an active session", async () => {
    const sessionId = "active-session";
    const manager = {
        databaseFactory: () => factory,
        authorize: ( operation, target ) => entity.isAuthorized( operation, target.namespace() ),
        readDocumentRecord: async () => { throw new Error( "Database read failed" ); }
    };
    const factory = {
        databaseFromUri: () => ( {} ), databaseManager: manager,
        documentFromUri: async uri => {
            const record = await manager.readDocumentRecord( uri );
            return record == null ? undefined : { isNew: () => false, toRecord: async () => record };
        },
        uriToPath: uri => uri.split( "?" )[0],
        isUriDocument: () => true, documentId: () => "example"
    };
    const service = {
        start: async () => {},
        authorizedEntity: () => entity,
        databaseFactory: () => factory
    };
    const response = {
        statusCode: 0,
        setHeader: () => {},
        end: body => { response.body = body; }
    };
    const entity = createAuthorizedEntity();
    entity.authorizations.push( { namespace: ":rest:sipx:users:example", authorizationTypes: ["read"] } );
    await database.databaseServiceFactory.add( sessionId, service );
    try {
        const adapter = new restDatabaseAdapter.AbstractServerRestDatabaseAdapter(
            () => sessionId, async () => ( {} )
        );
        await adapter.handleRequest( {
            request: { url: "/rest/sipx/users/example", method: "GET", headers: { cookie: "sipxapp_session=client" } },
            response
        } );
        assert.equal( response.statusCode, 500 );
        assert.equal( response.body, "Database read failed" );
        manager.readDocumentRecord = async () => {
            throw new database.DatabasePermissionDeniedError( "read", { namespace: () => ":rest:sipx:users:example" } );
        };
        const deniedResponse = {
            statusCode: 0,
            setHeader: () => {},
            end: body => { deniedResponse.body = body; }
        };
        await adapter.handleRequest( {
            request: { url: "/rest/sipx/users/example", method: "GET", headers: { cookie: "sipxapp_session=client" } },
            response: deniedResponse
        } );
        assert.equal( deniedResponse.statusCode, 403 );
    } finally {
        database.databaseServiceFactory.remove( sessionId );
    }
} );

test( "REST database enforces session grants and separates create from update", async () => {
    const sessionId = "rest-access-session";
    const collectionPath = "/rest/sipx/users";
    const records = new Map( [
        [collectionPath + "/alice", { path: collectionPath + "/alice", pin: "alice-secret" }],
        [collectionPath + "/bob", { path: collectionPath + "/bob", pin: "bob-secret" }]
    ] );
    const operations = [];
    const factory = {
        databaseFromUri: () => collection,
        uriToPath: uri => uri.split( "?" )[0],
        isUriDocument: uri => uri.split( "?" )[0].split( "/" ).length % 2 === 1,
        documentId: uri => uri.split( "?" )[0].split( "/" ).at( -1 ),
        collectionNameFromUri: () => "users",
        databasePrefix: () => "/rest/sipx"
    };
    const manager = {
        databaseFactory: () => factory,
        authorize: ( operation, target ) => entity.isAuthorized( operation, target.namespace() ),
        requireAuthorization( operation, target ) {
            if( !this.authorize( operation, target ) ) {
                throw new database.DatabasePermissionDeniedError( operation, target );
            }
        },
        readDocumentRecord: async uri => { operations.push( "read" ); return records.get( uri ); },
        documentRecords: async () => { operations.push( "list" ); return new Map( records ); },
        newDocumentRecordId: async () => "generated",
        createDocumentRecord: async ( uri, record ) => { operations.push( "create" ); records.set( uri, record ); },
        updateDocumentRecord: async ( uri, record ) => { operations.push( "update" ); records.set( uri, record ); },
        deleteDocumentRecord: async uri => { operations.push( "delete" ); return records.delete( uri ); }
    };
    factory.databaseManager = manager;
    factory.collectionFromUri = () => ( {} );
    const document = uri => {
        let record = { path: uri };
        return {
            namespace: () => uri.replaceAll( "/", ":" ),
            path: () => uri,
            isNew: () => uri.endsWith( "/new" ),
            id: { setValue: value => { record.path = collectionPath + "/" + value; } },
            collectionDatabase: collection,
            fromRecord: value => { record = { ...value }; },
            toRecord: async () => record,
            create: async () => {
                manager.requireAuthorization( "create", collection );
                manager.requireAuthorization( "create", document( uri ) );
                await manager.createDocumentRecord( uri, record );
            },
            update: async () => {
                manager.requireAuthorization( "update", document( uri ) );
                if( !records.has( uri ) ) throw new Error( "Document does not exist at requested path" );
                await manager.updateDocumentRecord( uri, record );
            },
            delete: async () => {
                manager.requireAuthorization( "delete", collection );
                manager.requireAuthorization( "delete", document( uri ) );
                return manager.deleteDocumentRecord( uri );
            }
        };
    };
    factory.newDocumentFromUri = document;
    factory.documentFromUri = async uri => {
        if( uri.endsWith( "/new" ) ) return document( uri );
        manager.requireAuthorization( "read", document( uri ) );
        const record = await manager.readDocumentRecord( uri );
        if( record == null ) return undefined;
        const result = document( uri );
        result.fromRecord( record );
        return result;
    };
    const collection = {
        namespace: () => collectionPath.replaceAll( "/", ":" ),
        documents: async filters => {
            manager.requireAuthorization( "list", collection );
            manager.requireAuthorization( "read", collection );
            const selected = await manager.documentRecords( collection, filters );
            return new Map( Array.from( selected, ([uri, record]) => {
                if( record.path !== uri ) {
                    throw new Error( "Database record path does not match document URI" );
                }
                const result = document( uri );
                result.fromRecord( record );
                return [uri, result];
            } ).filter( ([, result]) => manager.authorize( "list", result ) ) );
        }
    };
    const service = {
        start: async () => {},
        authorizedEntity: () => entity,
        databaseFactory: () => factory
    };
    const entity = createAuthorizedEntity();
    const adapter = new restDatabaseAdapter.AbstractServerRestDatabaseAdapter(
        () => sessionId, async () => ( {} )
    );
    const grant = ( namespace, ...types ) =>
        entity.authorizations.splice( 0, entity.authorizations.length, { namespace, authorizationTypes: types } );
    const request = async ( method, uri, body ) => {
        const incoming = Readable.from( body == null ? [] : [JSON.stringify( body )] );
        Object.assign( incoming, { url: uri, method, headers: { cookie: "sipxapp_session=client" } } );
        const response = { statusCode: 0, setHeader: () => {}, end: body => { response.body = body; } };
        await adapter.handleRequest( { request: incoming, response } );
        return response;
    };
    await database.databaseServiceFactory.add( sessionId, service );
    try {
        grant( ":rest:sipx:users:alice", "read" );
        assert.equal( (await request( "GET", collectionPath + "/alice" )).statusCode, 200 );
        assert.equal( (await request( "GET", collectionPath + "/bob" )).statusCode, 403 );
        assert.equal( (await request( "GET", collectionPath )).statusCode, 403 );
        assert.equal( (await request( "POST", collectionPath + "/alice", records.get( collectionPath + "/alice" ) )).statusCode, 403 );

        grant( ":rest:sipx:users", "create" );
        const newDocumentResponse = await request( "GET", collectionPath + "/new" );
        assert.equal( newDocumentResponse.statusCode, 200 );
        assert.equal( JSON.parse( newDocumentResponse.body ).path, collectionPath + "/generated" );
        const newRecord = { path: collectionPath + "/charlie" };
        const createResponse = await request( "PUT", newRecord.path, newRecord );
        assert.equal( createResponse.statusCode, 200 );
        assert.deepEqual( JSON.parse( createResponse.body ), newRecord );
        assert.equal( operations.at( -1 ), "create" );
        assert.equal( (await request( "POST", newRecord.path, newRecord )).statusCode, 403 );
        assert.equal( (await request( "PUT", newRecord.path, { path: collectionPath + "/bob" } )).statusCode, 500 );

        grant( ":rest:sipx:users:charlie", "update" );
        assert.equal( (await request( "POST", newRecord.path, newRecord )).statusCode, 200 );
        assert.equal( operations.at( -1 ), "update" );
        assert.equal( (await request( "PUT", newRecord.path, newRecord )).statusCode, 403 );

        grant( ":rest:sipx:users", "list", "read" );
        const listed = await request( "POST", collectionPath, [] );
        assert.equal( listed.statusCode, 200 );
        assert.deepEqual( Object.keys( JSON.parse( listed.body ) ).sort(), [...records.keys()].sort() );
        const operationCount = operations.length;
        assert.equal( (await request( "PUT", collectionPath, [] )).statusCode, 501 );
        assert.equal( operations.length, operationCount );
        const isAuthorized = entity.isAuthorized.bind( entity );
        entity.isAuthorized = ( type, namespace ) =>
            namespace !== ":rest:sipx:users:bob" && isAuthorized( type, namespace );
        const filtered = await request( "GET", collectionPath );
        assert.equal( filtered.statusCode, 200 );
        assert.equal( JSON.parse( filtered.body )[collectionPath + "/bob"], undefined );
        entity.isAuthorized = isAuthorized;
        const authorize = manager.authorize;
        manager.authorize = ( operation, target ) =>
            target.namespace() !== ":rest:sipx:users:alice" && authorize( operation, target );
        assert.equal( (await request( "GET", collectionPath + "/alice" )).statusCode, 403 );
        const filteredByManager = await request( "GET", collectionPath );
        assert.equal( filteredByManager.statusCode, 200 );
        assert.equal( JSON.parse( filteredByManager.body )[collectionPath + "/alice"], undefined );
        manager.authorize = authorize;
        records.set( collectionPath + "/bob", { path: "/rest/sipx/users/other" } );
        assert.equal( (await request( "GET", collectionPath )).statusCode, 500 );
        assert.equal( (await request( "DELETE", newRecord.path )).statusCode, 403 );
    } finally {
        database.databaseServiceFactory.remove( sessionId );
    }
} );

test( "client database adapter uses PUT for create and surfaces delete denial", async () => {
    const originalFetch = globalThis.fetch;
    const requests = [];
    try {
        globalThis.fetch = async ( url, options ) => {
            requests.push( { url, ...options } );
            return options.method === "DELETE" ?
                new Response( null, { status: 403 } ) :
                Response.json( { path: "/rest/sipx/users/alice" } );
        };
        const adapter = new clientDatabaseAdapter.AbstractClientRestDatabaseAdapter( "https://localhost" );
        await adapter.put( "/rest/sipx/users/alice", { path: "/rest/sipx/users/alice" } );
        await adapter.post( "/rest/sipx/users/alice", { path: "/rest/sipx/users/alice" } );
        await assert.rejects( adapter.delete( "/rest/sipx/users/alice" ), /REST DELETE failed: 403/ );
        assert.deepEqual( requests.map( request => request.method ), ["PUT", "POST", "DELETE"] );
        assert.ok( requests.every( request => request.credentials === "include" ) );
    } finally {
        globalThis.fetch = originalFetch;
    }
} );

test( "service factory awaits startup, prevents duplicates, and publishes only running services", async () => {
    const factory = new common.ServiceFactory();
    let finishStartup;
    let starts = 0;
    const service = {
        start: async () => {
            starts++;
            await new Promise( resolve => { finishStartup = resolve; } );
        }
    };
    const adding = factory.add( "session", service );
    assert.equal( factory.get( "session" ), undefined );
    await assert.rejects( factory.add( "session", service ), /duplicate/ );
    finishStartup();
    await adding;
    assert.equal( starts, 1 );
    assert.equal( factory.get( "session" ), service );
    await assert.rejects( factory.add( "session", service ), /duplicate/ );
} );

test( "service startup failures propagate and permit a subsequent registration", async () => {
    const factory = new common.ServiceFactory();
    const failedService = { start: async () => { throw new Error( "startup failed" ); } };
    await assert.rejects( factory.add( "session", failedService ), /startup failed/ );
    assert.equal( factory.get( "session" ), undefined );
    const service = { start: async () => {} };
    await factory.add( "session", service );
    assert.equal( factory.get( "session" ), service );
} );

test( "session registration starts security before database and cleans up on failure", async () => {
    const events = [];
    const securityFactory = new common.ServiceFactory();
    const databaseFactory = new common.ServiceFactory();
    const securityService = {
        start: async () => { events.push( "security start" ); },
        stop: async () => { events.push( "security stop" ); }
    };
    const databaseService = {
        start: async () => {
            events.push( "database start" );
            assert.equal( securityFactory.get( "server-session" ), securityService );
            throw new Error( "database startup failed" );
        },
        stop: async () => { events.push( "database stop" ); }
    };
    const manager = new sessionManager.GenericSessionManager(
        () => databaseService, () => securityService, () => databaseFactory, () => securityFactory
    );
    await assert.rejects( manager.addSession( "client-session", "server-session" ), /database startup failed/ );
    assert.deepEqual( events, ["security start", "database start", "security stop"] );
    assert.equal( securityFactory.get( "server-session" ), undefined );
    assert.equal( databaseFactory.get( "server-session" ), undefined );
    assert.equal( manager.serverSessionIdForClient( "client-session" ), undefined );
} );

test( "session registration reserves client and server IDs during startup", async () => {
    let finishStartup;
    const securityFactory = new common.ServiceFactory();
    const databaseFactory = new common.ServiceFactory();
    const securityService = {
        start: async () => { await new Promise( resolve => { finishStartup = resolve; } ); },
        stop: async () => {}
    };
    const databaseService = { start: async () => {}, stop: async () => {}, setAuthorizedEntity: async () => {} };
    const manager = new sessionManager.GenericSessionManager(
        () => databaseService, () => securityService, () => databaseFactory, () => securityFactory
    );
    const adding = manager.addSession( "client-session", "server-session" );
    await assert.rejects( manager.addSession( "client-session", "other-server" ), /duplicate client/ );
    await assert.rejects( manager.addSession( "other-client", "server-session" ), /duplicate server/ );
    finishStartup();
    assert.equal( await adding, "server-session" );
    await manager.removeSession( "server-session" );
} );

test( "session authentication installs and removes the authorized entity", async () => {
    const events = [];
    const databaseFactory = new common.ServiceFactory();
    const securityFactory = new common.ServiceFactory();
    let currentEntity;
    const databaseService = {
        start: async () => {},
        stop: async () => { events.push( "database stop" ); },
        setAuthorizedEntity: async entity => {
            events.push( entity == null ? "clear entity" : "set entity" );
            currentEntity = entity;
        }
    };
    const securityService = { start: async () => {}, stop: async () => { events.push( "security stop" ); } };
    const manager = new sessionManager.GenericSessionManager(
        () => databaseService, () => securityService, () => databaseFactory, () => securityFactory
    );
    const entity = createAuthorizedEntity();
    const sessionAuthentication = { authId: "alice", claims: new Map() };
    await manager.addSession( "client-session", "server-session" );
    await assert.rejects( manager.authenticate( "server-session", { ...sessionAuthentication, authId: "bob" }, entity ),
        /does not match/ );
    assert.equal( currentEntity, undefined );
    assert.equal( await manager.authentication( "server-session" ), undefined );
    await manager.authenticate( "server-session", sessionAuthentication, entity );
    assert.equal( currentEntity, entity );
    assert.equal( (await manager.authentication( "server-session" )).authId, "alice" );
    await assert.rejects( manager.authenticate( "server-session", sessionAuthentication, entity ), /already authenticated/ );
    await manager.removeSession( "server-session" );
    assert.equal( currentEntity, undefined );
    assert.deepEqual( events, ["set entity", "clear entity", "database stop", "security stop"] );
} );

test( "session authentication does not publish a session if setting the entity fails", async () => {
    const databaseFactory = new common.ServiceFactory();
    const securityFactory = new common.ServiceFactory();
    const failure = new Error( "setting entity failed" );
    const databaseService = {
        start: async () => {}, stop: async () => {},
        setAuthorizedEntity: async entity => { if( entity != null ) throw failure; }
    };
    const securityService = { start: async () => {}, stop: async () => {} };
    const manager = new sessionManager.GenericSessionManager(
        () => databaseService, () => securityService, () => databaseFactory, () => securityFactory
    );
    await manager.addSession( "client-session", "server-session" );
    await assert.rejects( manager.authenticate(
        "server-session", { authId: "alice", claims: new Map() }, createAuthorizedEntity()
    ), error => error === failure );
    assert.equal( await manager.authentication( "server-session" ), undefined );
    await manager.removeSession( "server-session" );
} );

test( "session removal stops services even if clearing the authorized entity fails", async () => {
    const events = [];
    const databaseFactory = new common.ServiceFactory();
    const securityFactory = new common.ServiceFactory();
    const failure = new Error( "clearing entity failed" );
    const databaseService = {
        start: async () => {},
        stop: async () => { events.push( "database stop" ); },
        setAuthorizedEntity: async () => { throw failure; }
    };
    const securityService = { start: async () => {}, stop: async () => { events.push( "security stop" ); } };
    const manager = new sessionManager.GenericSessionManager(
        () => databaseService, () => securityService, () => databaseFactory, () => securityFactory
    );
    await manager.addSession( "client-session", "server-session" );
    await assert.rejects( manager.removeSession( "server-session" ),
        error => error instanceof AggregateError && error.errors.includes( failure ) );
    assert.deepEqual( events, ["database stop", "security stop"] );
    assert.equal( databaseFactory.get( "server-session" ), undefined );
    assert.equal( securityFactory.get( "server-session" ), undefined );
    assert.equal( manager.serverSessionIdForClient( "client-session" ), undefined );
} );

test( "session removal prevents an in-progress authentication from publishing an entity", async () => {
    const databaseFactory = new common.ServiceFactory();
    const securityFactory = new common.ServiceFactory();
    let finishSettingEntity;
    let currentEntity;
    const databaseService = {
        start: async () => {}, stop: async () => {},
        setAuthorizedEntity: async entity => {
            if( entity != null ) {
                await new Promise( resolve => { finishSettingEntity = resolve; } );
            }
            currentEntity = entity;
        }
    };
    const securityService = { start: async () => {}, stop: async () => {} };
    const manager = new sessionManager.GenericSessionManager(
        () => databaseService, () => securityService, () => databaseFactory, () => securityFactory
    );
    const entity = createAuthorizedEntity();
    const sessionAuthentication = { authId: "alice", claims: new Map() };
    await manager.addSession( "client-session", "server-session" );
    const pending = manager.authenticate( "server-session", sessionAuthentication, entity );
    await assert.rejects( manager.authenticate( "server-session", sessionAuthentication, entity ), /already authenticated/ );
    const removal = manager.removeSession( "server-session" );
    finishSettingEntity();
    await assert.rejects( pending, /not active/ );
    await removal;
    assert.equal( currentEntity, undefined );
    assert.equal( await manager.authentication( "server-session" ), undefined );
} );

test( "action waits for asynchronous Finish and returns its result", async () => {
    const action = createAction();
    const notifications = [];
    const execution = action.execute( async ( _observable, _observation, stateName ) => {
        notifications.push( stateName );
    } );
    await new Promise( resolve => setImmediate( resolve ) );
    assert.equal( action.isFinished(), false );
    await action.finish();
    assert.equal( await timeout( execution ), "finished" );
    assert.deepEqual( notifications, ["Start", "Finish"] );
} );

test( "asynchronous Finish callback errors reject execute", async () => {
    const action = createAction();
    const execution = assert.rejects( timeout( action.execute( async ( _observable, _observation, stateName ) => {
        if( stateName === "Finish" ) {
            throw new Error( "callback failed" );
        }
    } ) ), /callback failed/ );
    await new Promise( resolve => setImmediate( resolve ) );
    await assert.rejects( action.finish(), /callback failed/ );
    await execution;
} );

test( "an earlier failing observer cannot leave execute pending", async () => {
    const action = createAction();
    await action.subscribe( {
        observer: {},
        onNotify: async ( _observable, _observation, stateName ) => {
            if( stateName === "Finish" ) {
                throw new Error( "observer failed" );
            }
        }
    } );
    const execution = assert.rejects( timeout( action.execute() ), /observer failed/ );
    await new Promise( resolve => setImmediate( resolve ) );
    await assert.rejects( action.finish(), /observer failed/ );
    await execution;
} );

test( "nested transitions do not emit a stale Start notification", async () => {
    const action = new class extends common.AbstractAction {
        constructor() {
            super( { name: "nested-transition" } );
            this.startState = new class extends common.AbstractState {
                async onEnter() {
                    return this.stateMachine.finishState;
                }
            }( { name: "Start", stateMachine: this } );
        }

        result() {
            return "finished";
        }
    }();
    const notifications = [];
    assert.equal( await timeout( action.execute( async ( _observable, _observation, stateName ) => {
        notifications.push( stateName );
    } ) ), "finished" );
    assert.deepEqual( notifications, ["Finish"] );
} );

test( "network failure consumes one login retry and preserves the Failed notification", async () => {
    const originalFetch = globalThis.fetch;
    const service = new client.SipxClientAuthenticationService( context, "http://localhost" );
    const sessionId = "client-session";
    try {
        globalThis.fetch = async () => new Response( null, { status: 401 } );
        await authentication.authenticationServiceFactory.add( sessionId, service );
        const action = new basicLogin.BasicLogin( 1, sessionId );
        const notifications = [];
        await action.subscribe( {
            observer: {},
            onNotify: async ( _observable, _observation, stateName ) => notifications.push( stateName )
        } );
        await action.start();
        globalThis.fetch = async () => { throw new Error( "network failed" ); };
        await assert.rejects( action.signal( "submitCredentials", { username: "user", password: "password" } ), /network failed/ );
        assert.equal( action.currentStateName(), "Failed" );
        assert.equal( notifications.filter( stateName => stateName === "Failed" ).length, 1 );
        await action.signal( "retry", undefined );
        await assert.rejects( action.signal( "submitCredentials", { username: "user", password: "password" } ), /network failed/ );
        assert.equal( action.currentStateName(), "Finish" );
        assert.ok( action.error() );
    } finally {
        authentication.authenticationServiceFactory.remove( sessionId );
        globalThis.fetch = originalFetch;
    }
} );

test( "rejected credentials and second-factor responses retain their login transitions", async () => {
    const originalFetch = globalThis.fetch;
    const service = new client.SipxClientAuthenticationService( context, "http://localhost" );
    const sessionId = "second-factor-session";
    try {
        globalThis.fetch = async () => new Response( null, { status: 401 } );
        await authentication.authenticationServiceFactory.add( sessionId, service );
        const action = new basicLogin.BasicLogin( 1, sessionId );
        await action.start();
        await action.signal( "submitCredentials", { username: "user", password: "wrong" } );
        assert.equal( action.currentStateName(), "Failed" );
        await action.signal( "retry", undefined );
        globalThis.fetch = async () => Response.json( {
            claims: {},
            authenticationMethod: "basic",
            authorizedEntityType: "user",
            authorizedEntityCollectionName: "users",
            authId: "user",
            pinRequired: true,
            magicLinkRequired: false
        } );
        await action.signal( "submitCredentials", { username: "user", password: "password" } );
        assert.equal( action.currentStateName(), "WaitingForPin" );
        assert.equal( service.authentication(), undefined );
    } finally {
        authentication.authenticationServiceFactory.remove( sessionId );
        globalThis.fetch = originalFetch;
    }
} );

test( "logout failures reject without clearing the authenticated entity", async () => {
    const originalFetch = globalThis.fetch;
    const service = new client.SipxClientAuthenticationService( context, "http://localhost" );
    try {
        globalThis.fetch = async () => new Response( null, { status: 401 } );
        await service.start();
        globalThis.fetch = async () => Response.json( {
            claims: {},
            authenticationMethod: "basic",
            authorizedEntityType: "user",
            authorizedEntityCollectionName: "users",
            authId: "user",
            pinRequired: false,
            magicLinkRequired: false
        } );
        await service.login( "basic", {}, async () => {}, "client-session" );
        globalThis.fetch = async () => new Response( null, { status: 503 } );
        await assert.rejects( service.logout(), /Logout request failed: 503/ );
        assert.equal( service.authentication()?.authId, "user" );
    } finally {
        globalThis.fetch = originalFetch;
    }
} );

test( "a successful login callback error does not clear or renotify the entity", async () => {
    const originalFetch = globalThis.fetch;
    const service = new client.SipxClientAuthenticationService( context, "http://localhost" );
    const entity = {
        claims: {},
        authenticationMethod: "basic",
        authorizedEntityType: "user",
        authorizedEntityCollectionName: "users",
        authId: "user",
        pinRequired: false,
        magicLinkRequired: false
    };
    try {
        globalThis.fetch = async () => new Response( null, { status: 401 } );
        await service.start();
        globalThis.fetch = async () => Response.json( entity );
        let notifications = 0;
        await assert.rejects( service.login( "basic", {}, async () => {
            notifications++;
            throw new Error( "callback failed" );
        }, "client-session" ), /callback failed/ );
        assert.equal( notifications, 1 );
        assert.equal( service.authentication()?.authId, "user" );
    } finally {
        globalThis.fetch = originalFetch;
    }
} );
