import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire( new URL( "../packages/webapp/package.json", import.meta.url ) );
const { createServer } = require( "vite" );
const repositoryRoot = fileURLToPath( new URL( "../../", import.meta.url ) );
let server;
let phone;
let TestCall;
let logger;
let common;

before( async () => {
    server = await createServer( {
        configFile: false,
        root: repositoryRoot,
        appType: "custom",
        logLevel: "silent",
        server: { middlewareMode: true },
        resolve: {
            alias: [{
                find: /^@dao\/common$/,
                replacement: repositoryRoot + "dao/packages/common/src/index.ts"
            }]
        },
        ssr: { noExternal: [/^@dao\//] }
    } );
    common = await server.ssrLoadModule( repositoryRoot + "dao/packages/common/src/index.ts" );
    const application = new class extends common.AbstractApplication {
        isInitialized = false;
    }( "phone-test", { configuration: { config: () => undefined } } );
    await application.start();
    logger = common.log;
    phone = await server.ssrLoadModule(
        repositoryRoot + "sipXapp/packages/webapp/src/phone/index.ts"
    );
    TestCall = class extends phone.JsSipxCall {
        static TestDialingState = class extends phone.JsSipxCall.JsDialingState {
            async onEnter() {
                this.call.dialedEndpoints = [...this.call.remoteEndpoints];
            }
        };

        dialingState = new TestCall.TestDialingState( phone.CallStates.Dialing, this );
    };
} );

after( async () => {
    await server?.close();
} );

function deferred() {
    let resolve;
    const promise = new Promise( complete => { resolve = complete; } );
    return { promise, resolve };
}

test( "lifecycle signals pass optional parameters to state entry and retain finish errors", async () => {
    const entries = [];
    const machine = new class extends common.AbstractStateMachine {
        startState = new class extends common.AbstractState {
            async onEnter( parameters ) { entries.push( ["start", parameters] ); }
        }( { name: "Start", stateMachine: this } );
        finishState = new class extends common.AbstractState {
            async onEnter( parameters ) { entries.push( ["finish", parameters] ); }
        }( { name: "Finish", stateMachine: this } );
    }( { name: "lifecycle-parameters-test" } );
    const startParameters = { source: "test" };
    const finishParameters = { reason: "completed" };
    const failure = new Error( "Expected finish error" );
    assert.equal( await machine.start( startParameters ), machine.startState );
    assert.equal( await machine.finish( finishParameters, failure ), machine.finishState );
    assert.equal( entries[0][1], startParameters );
    assert.equal( entries[1][1], finishParameters );
    assert.equal( machine.error(), failure );
    assert.deepEqual( entries.map( entry => entry[0] ), ["start", "finish"] );
} );

test( "signals wait for handler, exit, entry and notification before FIFO dispatch", { timeout: 5000 }, async () => {
    const handlerEntered = deferred();
    const handlerReleased = deferred();
    const exitEntered = deferred();
    const exitReleased = deferred();
    const entryEntered = deferred();
    const entryReleased = deferred();
    const notifyEntered = deferred();
    const notifyReleased = deferred();
    const events = [];
    const machine = new class extends common.AbstractStateMachine {
        startState = new class extends common.AbstractState {
            first = async () => {
                events.push( "first" );
                handlerEntered.resolve();
                await handlerReleased.promise;
                return machine.nextState;
            };
            second = async () => { events.push( "stale second" ); };
            async onExit() {
                exitEntered.resolve();
                await exitReleased.promise;
            }
        }( { name: "Initial", stateMachine: this } );
        nextState = new class extends common.AbstractState {
            async onEnter() {
                entryEntered.resolve();
                await entryReleased.promise;
            }
            second = async () => { events.push( "second" ); };
            third = async () => { events.push( "third" ); };
        }( { name: "Next", stateMachine: this } );
        finishState = new class extends common.AbstractState {}( { name: "Finish", stateMachine: this } );
    }( { name: "signal-order-test" } );
    await machine.start();
    await machine.subscribe( {
        observer: {},
        onNotify: async () => {
            notifyEntered.resolve();
            await notifyReleased.promise;
        }
    } );
    const first = machine.signal( "first" );
    await handlerEntered.promise;
    const second = machine.signal( "second" );
    const third = machine.signal( "third" );
    assert.deepEqual( events, ["first"] );
    handlerReleased.resolve();
    await exitEntered.promise;
    assert.deepEqual( events, ["first"] );
    exitReleased.resolve();
    await entryEntered.promise;
    assert.deepEqual( events, ["first"] );
    entryReleased.resolve();
    await notifyEntered.promise;
    assert.deepEqual( events, ["first"] );
    notifyReleased.resolve();
    const results = await Promise.all( [first, second, third] );
    assert.deepEqual( events, ["first", "second", "third"] );
    assert.ok( results.every( state => state === machine.nextState ) );
} );

test( "ignored signals skip handlers and preserve errors without blocking the queue", { timeout: 5000 }, async () => {
    let handled = 0;
    const machine = new class extends common.AbstractStateMachine {
        startState = new class extends common.AbstractState {
            skip = async () => { handled++; };
            handle = async () => { handled++; };
            ignored = ["skip"];
        }( { name: "Initial", stateMachine: this } );
        finishState = new class extends common.AbstractState {}( { name: "Finish", stateMachine: this } );
    }( { name: "ignored-signals-test" } );
    await machine.start();
    const failure = new Error( "Existing error" );
    await machine.signal( "handle", undefined, failure );
    const notifications = [];
    await machine.subscribe( {
        observer: {},
        onNotify: async ( _observable, _observation, stateName ) => notifications.push( stateName )
    } );
    assert.equal( await machine.signal( "skip", undefined, new Error( "Ignored error" ) ), machine.startState );
    assert.equal( handled, 1 );
    assert.equal( machine.error(), failure );
    assert.deepEqual( notifications, [] );
    await machine.startState.skip();
    assert.equal( handled, 2 );
    await machine.signal( "handle" );
    assert.equal( handled, 3 );
} );

test( "a rejected signal releases waiting signals without changing error semantics", { timeout: 5000 }, async () => {
    const handlerEntered = deferred();
    const handlerReleased = deferred();
    let recovered = false;
    const machine = new class extends common.AbstractStateMachine {
        startState = new class extends common.AbstractState {
            fail = async () => {
                handlerEntered.resolve();
                await handlerReleased.promise;
                throw new Error( "Expected signal failure" );
            };
            recover = async () => { recovered = true; };
        }( { name: "Initial", stateMachine: this } );
        finishState = new class extends common.AbstractState {}( { name: "Finish", stateMachine: this } );
    }( { name: "signal-failure-test" } );
    await machine.start();
    const failure = assert.rejects( machine.signal( "fail" ), /Expected signal failure/ );
    await handlerEntered.promise;
    const recovery = machine.signal( "recover" );
    assert.equal( recovered, false );
    handlerReleased.resolve();
    await failure;
    assert.equal( await recovery, machine.startState );
    assert.equal( recovered, true );
} );

test( "signal critical sections are independent for separate calls", { timeout: 5000 }, async () => {
    const handlerEntered = deferred();
    const handlerReleased = deferred();
    const first = new class extends TestCall {
        static WaitingDialingState = class extends TestCall.TestDialingState {
            async onEnter() {
                handlerEntered.resolve();
                await handlerReleased.promise;
            }
        };
        dialingState = new this.constructor.WaitingDialingState( phone.CallStates.Dialing, this );
    }( { direction: phone.CallDirections.Outgoing } );
    const second = new TestCall( { direction: phone.CallDirections.Outgoing } );
    await first.start();
    await second.start();
    const pending = first.signal( "dial", {
        direction: phone.CallDirections.Outgoing,
        localEndpoint: new phone.SipxEndpointImpl( { uri: "sip:101@example.com" } )
    } );
    await handlerEntered.promise;
    try {
        await second.signal( "disconnected" );
        assert.equal( second.currentStateName(), phone.CallStates.Idle );
        await second.finish();
        assert.equal( second.currentStateName(), phone.CallStates.Finish );
    } finally {
        handlerReleased.resolve();
        await pending;
    }
} );

test( "endpoint retains SIP identity independently of sipX users", () => {
    const endpoint = new phone.SipxEndpointImpl( {
        uri: "sip:101@example.com",
        displayName: "Test caller"
    } );
    assert.equal( endpoint.uri, "sip:101@example.com" );
    assert.equal( endpoint.displayName, "Test caller" );
} );

test( "call initializes before dialing and retains endpoint identity", async () => {
    const localEndpoint = new phone.SipxEndpointImpl( { uri: "sip:101@example.com" } );
    const remoteEndpoint = new phone.SipxEndpointImpl( { uri: "sip:102@example.com" } );
    const additionalRemoteEndpoint = new phone.SipxEndpointImpl( { uri: "sip:103@example.com" } );
    const remoteEndpoints = [remoteEndpoint, additionalRemoteEndpoint];
    const call = new TestCall( { direction: phone.CallDirections.Outgoing } );
    const otherCall = new phone.JsSipxCall( { direction: phone.CallDirections.Outgoing } );
    assert.ok( call instanceof phone.AbstractSipxCall );
    assert.ok( call.id );
    assert.notEqual( call.id, otherCall.id );
    assert.equal( call.direction, phone.CallDirections.Outgoing );
    assert.equal( call.localEndpoint, undefined );
    assert.equal( call.video, false );
    assert.deepEqual( otherCall.remoteEndpoints, [] );
    const callEndpoints = call.remoteEndpoints;
    assert.deepEqual( callEndpoints, [] );
    otherCall.remoteEndpoints.push( remoteEndpoint );
    assert.deepEqual( call.remoteEndpoints, [] );

    const updates = [];
    const observer = {};
    await call.subscribe( {
        observer,
        observationFilter: ["update"],
        onNotify: async ( observable, observation, stateName, object ) => {
            assert.equal( observable, call );
            assert.equal( object, call );
            updates.push( [observation, stateName] );
        }
    } );
    await call.start();
    assert.equal( call.currentStateName(), phone.CallStates.Idle );
    await call.signal( "dial", {
        direction: phone.CallDirections.Outgoing, localEndpoint, remoteEndpoints, video: true
    } );
    assert.equal( call.currentStateName(), phone.CallStates.Dialing );
    assert.equal( call.direction, "outgoing" );
    assert.equal( call.video, true );
    assert.equal( call.localEndpoint, localEndpoint );
    assert.deepEqual( call.remoteEndpoints, [remoteEndpoint, additionalRemoteEndpoint] );
    assert.equal( call.remoteEndpoints, callEndpoints );
    assert.deepEqual( call.dialedEndpoints, [remoteEndpoint, additionalRemoteEndpoint] );
    assert.ok( call.currentState() instanceof phone.JsSipxCall.JsDialingState );
    remoteEndpoints.pop();
    assert.equal( call.remoteEndpoints.length, 2 );
    await call.signal( "alerting" );
    assert.equal( call.currentStateName(), phone.CallStates.Alerting );
    assert.ok( call.currentState() instanceof phone.JsSipxCall.JsAlertingState );
    await call.signal( "connected" );
    assert.equal( call.currentStateName(), phone.CallStates.Connected );
    await call.signal( "disconnected" );
    assert.equal( call.currentStateName(), phone.CallStates.Disconnected );
    assert.equal( call.isFinished(), false );
    await call.finish();
    assert.equal( call.currentStateName(), phone.CallStates.Finish );
    assert.equal( call.isFinished(), true );
    assert.deepEqual( updates.map( update => update[1] ),
        ["Idle", "Dialing", "Alerting", "Connected", "Disconnected", "Finish"] );
    await call.unsubscribe( observer );
    assert.equal( call.hasObservers(), false );
} );

test( "incoming call rings, answers and connects independently of dialing", async () => {
    const localEndpoint = new phone.SipxEndpointImpl( { uri: "sip:101@example.com" } );
    const remoteEndpoint = new phone.SipxEndpointImpl( { uri: "sip:102@example.com" } );
    const call = new phone.JsSipxCall( {
        direction: phone.CallDirections.Incoming,
        localEndpoint,
        remoteEndpoint,
        video: true
    } );
    assert.equal( call.localEndpoint, localEndpoint );
    assert.equal( call.video, true );
    assert.deepEqual( call.remoteEndpoints, [remoteEndpoint] );
    const replacementEndpoint = new phone.SipxEndpointImpl( { uri: "sip:103@example.com" } );
    call.remoteEndpoints.push( replacementEndpoint );
    assert.deepEqual( call.remoteEndpoints, [remoteEndpoint, replacementEndpoint] );
    call.remoteEndpoints.splice( 0, 1 );
    assert.deepEqual( call.remoteEndpoints, [replacementEndpoint] );
    const states = [];
    await call.subscribe( {
        observer: {},
        onNotify: async ( _observable, _observation, stateName ) => { states.push( stateName ); }
    } );
    await call.start();
    assert.deepEqual( states, [phone.CallStates.Ringing] );
    assert.equal( call.currentStateName(), phone.CallStates.Ringing );
    assert.equal( call.direction, phone.CallDirections.Incoming );
    await call.signal( "answer" );
    assert.equal( call.currentStateName(), phone.CallStates.Answering );
    await call.signal( "connected" );
    assert.equal( call.currentStateName(), phone.CallStates.Connected );
    await call.signal( "disconnected" );
    assert.equal( call.currentStateName(), phone.CallStates.Disconnected );
} );

test( "outgoing call can connect without alerting and ignores late setup signals", async () => {
    const call = new TestCall( { direction: phone.CallDirections.Outgoing } );
    await call.start();
    await call.signal( "dial", {
        direction: phone.CallDirections.Outgoing,
        localEndpoint: new phone.SipxEndpointImpl( { uri: "sip:101@example.com" } )
    } );
    await call.signal( "connected" );
    await call.signal( "alerting" );
    assert.equal( call.video, false );
    assert.equal( call.currentStateName(), phone.CallStates.Connected );
    await call.signal( "disconnected" );
    await call.signal( "connected" );
    assert.equal( call.currentStateName(), phone.CallStates.Disconnected );
} );

test( "state ignore lists gate connected signals without blocking direct handler reuse", async () => {
    const localEndpoint = new phone.SipxEndpointImpl( { uri: "sip:101@example.com" } );
    for( const alerting of [false, true] ) {
        const call = new TestCall( { direction: phone.CallDirections.Outgoing } );
        await call.start();
        const idleState = call.currentState();
        assert.ok( idleState instanceof phone.AbstractSipxCall.BaseState );
        await call.signal( "connected" );
        assert.equal( call.currentState(), idleState );
        await call.signal( "dial", { direction: phone.CallDirections.Outgoing, localEndpoint } );
        if( alerting ) {
            await call.signal( "alerting" );
        }
        assert.equal( (await idleState.connected()).name, phone.CallStates.Connected );
        const connectingState = call.currentState();
        connectingState.complete = async () => connectingState.connected();
        await call.signal( "complete" );
        assert.equal( call.currentStateName(), phone.CallStates.Connected );
        const connectedState = call.currentState();
        await call.signal( "connected" );
        assert.equal( call.currentState(), connectedState );
        await call.signal( "transfer", {
            type: phone.TransferTypes.Direct,
            dialParameters: { direction: phone.CallDirections.Outgoing, localEndpoint }
        } );
        const transferringState = call.currentState();
        await call.signal( "connected" );
        assert.equal( call.currentState(), transferringState );
        await call.signal( "disconnected" );
        assert.ok( call.currentState() instanceof phone.AbstractSipxCall.BaseState );
        await call.signal( "connected" );
        assert.equal( call.currentStateName(), phone.CallStates.Disconnected );
        await call.finish();
        assert.ok( call.currentState() instanceof phone.AbstractSipxCall.BaseState );
    }
} );

test( "startup failure leaves the call disconnected and reports the error", async () => {
    const failure = new Error( "Registration unavailable" );
    const call = new class extends phone.JsSipxCall {
        static FailedStartState = class extends phone.JsSipxCall.JsStartState {
            async onEnter() { throw failure; }
        };

        startState = new this.constructor.FailedStartState( phone.CallStates.Start, this );
    }( { direction: phone.CallDirections.Outgoing } );
    await assert.rejects( call.start(), /Registration unavailable/ );
    assert.equal( call.currentStateName(), phone.CallStates.Disconnected );
    assert.equal( call.error(), failure );
    assert.equal( call.isFinished(), false );
} );

test( "unimplemented JsSIP dialing fails explicitly and disconnects", async () => {
    const call = new phone.JsSipxCall( { direction: phone.CallDirections.Outgoing } );
    await call.start();
    await assert.rejects( call.signal( "dial", {
        direction: phone.CallDirections.Outgoing,
        localEndpoint: new phone.SipxEndpointImpl( { uri: "sip:101@example.com" } )
    } ), /JsSIP dialing is not implemented/ );
    assert.equal( call.currentStateName(), phone.CallStates.Disconnected );
    assert.match( call.error().message, /JsSIP dialing is not implemented/ );
} );

test( "provider and phone support standard monitors and begin empty", async () => {
    const provider = new phone.JsSipxProvider();
    const clientPhone = new phone.JsSipxPhone();
    assert.ok( provider instanceof phone.AbstractSipxProvider );
    assert.ok( clientPhone instanceof phone.AbstractSipxPhone );
    assert.equal( provider.calls.size, 0 );
    assert.equal( clientPhone.endpoints.size, 0 );
    for( const observable of [provider, clientPhone] ) {
        const observer = {};
        await observable.subscribe( { observer } );
        assert.equal( observable.isObserver( observer ), true );
        await observable.unsubscribe( observer );
        assert.equal( observable.hasObservers(), false );
    }
} );

test( "held calls resume and both transfer types restore their previous state on failure", async () => {
    const localEndpoint = new phone.SipxEndpointImpl( { uri: "sip:101@example.com" } );
    const remoteEndpoint = new phone.SipxEndpointImpl( { uri: "sip:102@example.com" } );
    const consultationCall = new phone.JsSipxCall( {
        direction: phone.CallDirections.Incoming, localEndpoint, remoteEndpoint
    } );
    await consultationCall.start();
    await consultationCall.signal( "connected" );
    for( const held of [false, true] ) {
        for( const parameters of [
            { type: phone.TransferTypes.Consult, call: consultationCall },
            { type: phone.TransferTypes.Direct, dialParameters: {
                direction: phone.CallDirections.Outgoing, localEndpoint, remoteEndpoints: [remoteEndpoint]
            } }
        ] ) {
            const call = new phone.JsSipxCall( {
                direction: phone.CallDirections.Incoming, localEndpoint, remoteEndpoint
            } );
            await call.start();
            await call.signal( "connected" );
            await call.signal( "held" );
            assert.equal( call.currentStateName(), phone.CallStates.Held );
            if( !held ) {
                await call.signal( "connected" );
            }
            const previousState = call.currentState();
            const entries = [];
            const originalTraceIn = logger.traceIn;
            logger.traceIn = ( ...values ) => entries.push( values );
            try {
                await call.signal( "transfer", parameters );
            } finally {
                logger.traceIn = originalTraceIn;
            }
            assert.ok( entries.some( values =>
                values[0] === "SipxCall.transfer()" && values[2] === parameters.type
            ) );
            assert.equal( call.currentStateName(), phone.CallStates.Transferring );
            assert.ok( call.currentState() instanceof phone.JsSipxCall.JsTransferringState );
            await call.signal( "transferFailed", undefined, new Error( "Transfer rejected" ) );
            assert.equal( call.currentState(), previousState );
            await call.signal( "transfer", parameters );
            await call.signal( "disconnected" );
            assert.equal( call.currentStateName(), phone.CallStates.Disconnected );
            assert.equal( call.isFinished(), false );
        }
    }
} );

test( "successful transfer retains its outcome until finish and cannot transfer again", async () => {
    const localEndpoint = new phone.SipxEndpointImpl( { uri: "sip:101@example.com" } );
    const remoteEndpoint = new phone.SipxEndpointImpl( { uri: "sip:102@example.com" } );
    const call = new phone.JsSipxCall( {
        direction: phone.CallDirections.Incoming, localEndpoint, remoteEndpoint
    } );
    const parameters = {
        type: phone.TransferTypes.Direct,
        dialParameters: { direction: phone.CallDirections.Outgoing, localEndpoint }
    };
    await call.start();
    await call.signal( "connected" );
    await call.signal( "transfer", parameters );
    await call.signal( "transferred" );
    assert.equal( call.currentStateName(), phone.CallStates.Transferred );
    assert.ok( call.currentState() instanceof phone.AbstractSipxCall.DisconnectedState );
    assert.equal( call.isFinished(), false );
    for( const signal of ["disconnected", "transferFailed", "connected", "transfer"] ) {
        await call.signal( signal, parameters );
        assert.equal( call.currentStateName(), phone.CallStates.Transferred );
    }
    await call.finish();
    assert.equal( call.currentStateName(), phone.CallStates.Finish );
} );

test( "dial failure logs its context and always traces exit without logging parameters", async () => {
    const entries = [];
    const original = {
        traceIn: logger.traceIn,
        traceOut: logger.traceOut,
        warn: logger.warn
    };
    for( const method of Object.keys( original ) ) {
        logger[method] = ( ...values ) => entries.push( { method, values } );
    }
    try {
        const call = new phone.JsSipxCall( { direction: phone.CallDirections.Outgoing } );
        await call.start();
        const localEndpoint = new phone.SipxEndpointImpl( { uri: "sip:101@example.com" } );
        const parameters = { direction: phone.CallDirections.Outgoing, localEndpoint };
        await assert.rejects( call.signal( "dial", parameters ), /JsSIP dialing is not implemented/ );
        for( const label of ["SipxCall.Idle.dial()", "JsSipxCall.Dialing.onEnter()"] ) {
            assert.ok( entries.some( entry => entry.method === "traceIn" && entry.values[0] === label ) );
            assert.ok( entries.some( entry => entry.method === "traceOut" && entry.values[0] === label ) );
        }
        assert.ok( entries.some( entry =>
            entry.method === "warn" &&
            entry.values[0] === "Error dialing JsSIP call" &&
            entry.values[1] === call.id
        ) );
        assert.ok( entries.every( entry =>
            !entry.values.includes( parameters ) && !entry.values.includes( localEndpoint )
        ) );
        assert.equal( call.currentStateName(), phone.CallStates.Disconnected );
    } finally {
        Object.assign( logger, original );
    }
} );
