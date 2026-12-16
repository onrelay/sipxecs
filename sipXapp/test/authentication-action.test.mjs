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
let authorization;
let client;
let basicLogin;
let sessionManager;
let database;
let sipxApplication;
let sipxRestDatabase;
let sipxUser;
let sipxConfiguration;
let restDatabaseAdapter;
let clientDatabaseAdapter;
let sipxAuthenticate;
let loadCurrentEntity;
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
    authorization = await server.ssrLoadModule( source( "dao/packages/authorization/src/index.ts" ) );
    client = await server.ssrLoadModule( source( "sipXdao/src/client/authentication/sipxClientAuthenticationService.ts" ) );
    basicLogin = await server.ssrLoadModule( source( "sipXdao/src/client/authentication/action/basicLogin.ts" ) );
    sessionManager = await server.ssrLoadModule( source( "sipXdao/src/server/application/sipxSessionManager.ts" ) );
    database = await server.ssrLoadModule( source( "dao/packages/database/src/index.ts" ) );
    sipxApplication = await server.ssrLoadModule( source( "sipXdao/src/application/abstractSipxApplication.ts" ) );
    sipxRestDatabase = await server.ssrLoadModule( source( "sipXdao/src/database/backends/rest/sipxRestDatabaseManager.ts" ) );
    sipxUser = await server.ssrLoadModule( source( "sipXdao/src/database/base/sipxUserImpl.ts" ) );
    sipxConfiguration = await server.ssrLoadModule( source( "sipXdao/src/configuration/sipxConfigurationManager.ts" ) );
    restDatabaseAdapter = await server.ssrLoadModule( source( "dao/packages/server/src/database/backends/rest/abstractServerRestDatabaseAdapter.ts" ) );
    clientDatabaseAdapter = await server.ssrLoadModule( source( "dao/packages/client/src/database/backends/rest/abstractClientRestDatabaseAdapter.ts" ) );
    sipxAuthenticate = await server.ssrLoadModule( source( "sipXdao/src/server/action/sipxAuthenticate.ts" ) );
    loadCurrentEntity = await server.ssrLoadModule( source( "sipXdao/src/client/application/action/loadCurrentEntity.ts" ) );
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
    databaseManager.databaseAccessForPath = () => database.DatabaseAccess.allowAll();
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
        sipPassword: "sip-secret", aliases: ["other"], groups: [{ id: 13, name: "staff" }],
        userProfile: { emailAddress: "alice@example.test" }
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
            assert.deepEqual( body.userProfile, { emailAddress: "alice@example.test" } );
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
        databaseManager.databaseAccessForPath = () => database.DatabaseAccess.allowAll();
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
    const sessions = new sessionManager.SipxSessionManager(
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
        () => securityFactory,
        () => new authorization.GenericAuthorizationService( configuredContext ),
        () => authorization.authorizationServiceFactory
    );
    const requests = [];
    try {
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
        assert.equal( result.authenticatedEntity.authId, "alice" );
        assert.deepEqual( result.authenticatedEntity.authorizations, [{
            namespace: ":rest:sipx:users:alice", authorizationType: "read"
        }] );
        assert.equal( requests[0], "https://localhost/api/users/alice" );
        assert.equal( sessions.databaseService( result.sessionId ).currentEntity().sipxId.value(), "42" );
        assert.equal( sessions.databaseService( result.sessionId ).currentEntity().sipPassword.value(), "sip-secret" );
        assert.equal( authorization.authorizationServiceFactory.get( result.sessionId )
            .isAuthorized( "read", ":rest:sipx:users:alice" ), true );
        assert.equal( authorization.authorizationServiceFactory.get( result.sessionId )
            .isAuthorized( "read", ":rest:sipx:users:bob" ), false );
        const bob = await login( "bob-client", "bob", "5678" );
        const adapter = new restDatabaseAdapter.AbstractServerRestDatabaseAdapter(
            clientSessionId => sessions.serverSessionIdForClient( clientSessionId ),
            sessionId => sessions.authenticatedEntity( sessionId )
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
        await sessions.removeSession( result.sessionId );
        assert.equal( authorization.authorizationServiceFactory.get( result.sessionId ), undefined );
        assert.equal( authorization.authorizationServiceFactory.get( bob.sessionId )
            .isAuthorized( "read", ":rest:sipx:users:bob" ), true );
        for( const [clientId, username, password] of [
            ["wrong", "alice", "wrong"], ["empty", "alice", ""],
            ["absent", "missing", "1234"], ["alias", "alias", "1234"],
            ["path", "../alice", "1234"]
        ] ) {
            assert.equal( (await login( clientId, username, password )).authenticatedEntity, undefined );
            assert.equal( sessions.serverSessionIdForClient( clientId ), undefined );
        }
    } finally {
        await sessions.clear();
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
    const authorizationService = new authorization.GenericAuthorizationService( context );
    const authenticationService = new client.SipxClientAuthenticationService( context, "https://localhost" );
    const application = {
        sessionId,
        setCurrentEntity: entity => { application.currentEntity = entity; }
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
                    authorizations: [{ namespace: ":rest:sipx:users:alice", authorizationType: "read" }],
                    claims: {}, authenticationMethod: "basic", authenticatedEntityType: "user",
                    authenticatedEntityCollectionName: "users", authId: "alice",
                    pinRequired: false, magicLinkRequired: false
                } );
            }
            assert.equal( options.method, "GET" );
            return Response.json( { id: 42, userName: "alice", pintoken: "1234", sipPassword: "sip-secret" } );
        };
        await authorization.authorizationServiceFactory.add( common.AllSessions, authorizationService );
        await database.databaseServiceFactory.add( sessionId, databaseService );
        await authentication.authenticationServiceFactory.add( sessionId, authenticationService );
        await authenticationService.login( "basic", { username: "alice", password: "1234" }, async () => {}, sessionId );
        const action = new loadCurrentEntity.LoadCurrentEntity( application, authenticationService.authenticatedEntity() );
        await action.start();
        await action.signal( "load", undefined );
        assert.equal( action.currentStateName(), "Finish", action.error()?.message );
        assert.equal( application.currentEntity.id.value(), "alice" );
        assert.equal( application.currentEntity.pin.value(), "1234" );
        assert.equal( application.currentEntity.sipPassword.value(), "sip-secret" );
        const otherUser = factory.newDocumentFromUri( "/rest/sipx/users/bob" );
        await assert.rejects( otherUser.read(), /permissionDenied/ );
        assert.equal( requests.filter( url => url.endsWith( "/api/users/bob" ) ).length, 0 );
    } finally {
        authentication.authenticationServiceFactory.remove( sessionId );
        database.databaseServiceFactory.remove( sessionId );
        authorization.authorizationServiceFactory.remove( common.AllSessions );
        globalThis.fetch = originalFetch;
    }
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

test( "REST database returns 403 when a session disappears after filtering", async () => {
    const sessionId = "disappearing-session";
    const factory = {
        databaseFromUri: () => {
            database.databaseServiceFactory.remove( sessionId );
            return {};
        }
    };
    const service = {
        start: async () => {},
        currentEntity: () => ( {} ),
        setCurrentEntity: async () => {},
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
        readDocumentRecord: async () => { throw new Error( "Database read failed" ); }
    };
    const factory = {
        databaseFromUri: () => ( {} ), databaseManager: manager,
        uriToPath: uri => uri.split( "?" )[0],
        isUriDocument: () => true, documentId: () => "example"
    };
    const service = {
        start: async () => {},
        currentEntity: () => ( {} ),
        setCurrentEntity: async () => {},
        databaseFactory: () => factory
    };
    const response = {
        statusCode: 0,
        setHeader: () => {},
        end: body => { response.body = body; }
    };
    const authorizationService = new authorization.GenericAuthorizationService( context );
    await database.databaseServiceFactory.add( sessionId, service );
    await authorization.authorizationServiceFactory.add( sessionId, authorizationService );
    authorizationService.updateAuthorizationManagers( [
        new authorization.GenericAuthorizationManager( { namespace: ":rest:sipx:users:example", authorizationType: "read" } )
    ] );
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
    } finally {
        database.databaseServiceFactory.remove( sessionId );
        authorization.authorizationServiceFactory.remove( sessionId );
        await authorizationService.stop();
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
        databaseFromUri: () => ( {} ),
        uriToPath: uri => uri.split( "?" )[0],
        isUriDocument: uri => uri.split( "?" )[0].split( "/" ).length % 2 === 1,
        documentId: uri => uri.split( "?" )[0].split( "/" ).at( -1 ),
        collectionNameFromUri: () => "users",
        databasePrefix: () => "/rest/sipx"
    };
    const manager = {
        databaseFactory: () => factory,
        readDocumentRecord: async uri => { operations.push( "read" ); return records.get( uri ); },
        documentRecords: async () => { operations.push( "list" ); return new Map( records ); },
        newDocumentRecordId: async () => "generated",
        createDocumentRecord: async ( uri, record ) => { operations.push( "create" ); records.set( uri, record ); },
        updateDocumentRecord: async ( uri, record ) => { operations.push( "update" ); records.set( uri, record ); },
        deleteDocumentRecord: async uri => { operations.push( "delete" ); return records.delete( uri ); }
    };
    factory.databaseManager = manager;
    factory.collectionFromUri = () => ( {} );
    const service = {
        start: async () => {},
        currentEntity: () => ( {} ),
        setCurrentEntity: async () => {},
        databaseFactory: () => factory
    };
    const authorizationService = new authorization.GenericAuthorizationService( context );
    const adapter = new restDatabaseAdapter.AbstractServerRestDatabaseAdapter(
        () => sessionId, async () => ( {} )
    );
    const grant = ( namespace, ...types ) => authorizationService.updateAuthorizationManagers(
        types.map( authorizationType => new authorization.GenericAuthorizationManager( { namespace, authorizationType } ) )
    );
    const request = async ( method, uri, body ) => {
        const incoming = Readable.from( body == null ? [] : [JSON.stringify( body )] );
        Object.assign( incoming, { url: uri, method, headers: { cookie: "sipxapp_session=client" } } );
        const response = { statusCode: 0, setHeader: () => {}, end: body => { response.body = body; } };
        await adapter.handleRequest( { request: incoming, response } );
        return response;
    };
    await database.databaseServiceFactory.add( sessionId, service );
    await authorization.authorizationServiceFactory.add( sessionId, authorizationService );
    try {
        grant( ":rest:sipx:users:alice", "read" );
        assert.equal( (await request( "GET", collectionPath + "/alice" )).statusCode, 200 );
        assert.equal( (await request( "GET", collectionPath + "/bob" )).statusCode, 403 );
        assert.equal( (await request( "GET", collectionPath )).statusCode, 403 );
        assert.equal( (await request( "POST", collectionPath + "/alice", records.get( collectionPath + "/alice" ) )).statusCode, 403 );

        grant( ":rest:sipx:users", "create" );
        assert.equal( (await request( "GET", collectionPath + "/new" )).statusCode, 200 );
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
        assert.equal( (await request( "PUT", collectionPath, [] )).statusCode, 403 );
        assert.equal( operations.length, operationCount );
        const isAuthorized = authorizationService.isAuthorized.bind( authorizationService );
        authorizationService.isAuthorized = ( type, namespace, key ) =>
            namespace !== ":rest:sipx:users:bob" && isAuthorized( type, namespace, key );
        const filtered = await request( "GET", collectionPath );
        assert.equal( filtered.statusCode, 200 );
        assert.equal( JSON.parse( filtered.body )[collectionPath + "/bob"], undefined );
        authorizationService.isAuthorized = isAuthorized;
        records.set( collectionPath + "/bob", { path: "/rest/sipx/users/other" } );
        assert.equal( (await request( "GET", collectionPath )).statusCode, 500 );
        assert.equal( (await request( "DELETE", newRecord.path )).statusCode, 403 );
    } finally {
        database.databaseServiceFactory.remove( sessionId );
        authorization.authorizationServiceFactory.remove( sessionId );
        await authorizationService.stop();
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
    const manager = new sessionManager.SipxSessionManager(
        () => databaseService, () => securityService, () => databaseFactory, () => securityFactory,
        () => new authorization.GenericAuthorizationService( context ),
        () => authorization.authorizationServiceFactory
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
    const databaseService = { start: async () => {}, stop: async () => {} };
    const manager = new sessionManager.SipxSessionManager(
        () => databaseService, () => securityService, () => databaseFactory, () => securityFactory,
        () => new authorization.GenericAuthorizationService( context ),
        () => authorization.authorizationServiceFactory
    );
    const adding = manager.addSession( "client-session", "server-session" );
    await assert.rejects( manager.addSession( "client-session", "other-server" ), /duplicate client/ );
    await assert.rejects( manager.addSession( "other-client", "server-session" ), /duplicate server/ );
    finishStartup();
    assert.equal( await adding, "server-session" );
    await manager.removeSession( "server-session" );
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
                    await this.stateMachine.finish();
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
            authorizations: [],
            claims: {},
            authenticationMethod: "basic",
            authenticatedEntityType: "user",
            authenticatedEntityCollectionName: "users",
            authId: "user",
            pinRequired: true,
            magicLinkRequired: false
        } );
        await action.signal( "submitCredentials", { username: "user", password: "password" } );
        assert.equal( action.currentStateName(), "WaitingForPin" );
        assert.equal( service.authenticatedEntity(), undefined );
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
            authorizations: [],
            claims: {},
            authenticationMethod: "basic",
            authenticatedEntityType: "user",
            authenticatedEntityCollectionName: "users",
            authId: "user",
            pinRequired: false,
            magicLinkRequired: false
        } );
        await service.login( "basic", {}, async () => {}, "client-session" );
        globalThis.fetch = async () => new Response( null, { status: 503 } );
        await assert.rejects( service.logout(), /Logout request failed: 503/ );
        assert.equal( service.authenticatedEntity()?.authId, "user" );
    } finally {
        globalThis.fetch = originalFetch;
    }
} );

test( "a successful login callback error does not clear or renotify the entity", async () => {
    const originalFetch = globalThis.fetch;
    const service = new client.SipxClientAuthenticationService( context, "http://localhost" );
    const entity = {
        authorizations: [],
        claims: {},
        authenticationMethod: "basic",
        authenticatedEntityType: "user",
        authenticatedEntityCollectionName: "users",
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
        assert.equal( service.authenticatedEntity()?.authId, "user" );
    } finally {
        globalThis.fetch = originalFetch;
    }
} );
