import { AuthenticatedEntity, authenticationServiceFactory } from "@dao/authentication";
import { AbstractState, AbstractStateMachine, log, State } from "@dao/common";
import { DatabasePlatforms, databaseServiceFactory } from "@dao/database";
import { SipxUser } from "../../../database/spec/sipxUser";
import { sipxRestDatabaseName } from "../../../database/backends/rest/sipxRestDatabaseManager";
import { SipxClientApplication } from "../sipxClientApplication";

export const EmptyCount = 0;

export const LoadCurrentEntityStates = {
    Start: "Start",
    Loading: "Loading",
    Finish: "Finish",
    Failed: "Failed"
} as const;

export class LoadCurrentEntity extends AbstractStateMachine {

    private static BaseState = class extends AbstractState {
        constructor( params: { name: string; stateMachine: LoadCurrentEntity } ) {
            super( params );
            this.action = params.stateMachine;
        }

        readonly action: LoadCurrentEntity;
    }

    private static StartState = class extends LoadCurrentEntity.BaseState {
        load = async (): Promise<State> => this.action.loadEntity();
    }

    private static FailedState = class extends LoadCurrentEntity.BaseState {
        retry = async (): Promise<State> => this.action.loadEntity();
    }

    private static FinishState = class extends AbstractState {
    }

    private static LoadingState = class extends AbstractState {
    }

    constructor( application: SipxClientApplication, authenticatedEntity: AuthenticatedEntity ) {
        super( { name: "loadCurrentEntity" } );
        this.application = application;
        this.authenticatedEntity = authenticatedEntity;
        this.startState = new LoadCurrentEntity.StartState( { name: LoadCurrentEntityStates.Start, stateMachine: this } );
        this.loadingState = new LoadCurrentEntity.LoadingState( { name: LoadCurrentEntityStates.Loading, stateMachine: this } );
        this.finishState = new LoadCurrentEntity.FinishState( { name: LoadCurrentEntityStates.Finish, stateMachine: this } );
        this.failedState = new LoadCurrentEntity.FailedState( { name: LoadCurrentEntityStates.Failed, stateMachine: this } );
    }

    private async loadEntity(): Promise<State> {
        log.traceIn( "LoadCurrentEntity.loadEntity()", this.authenticatedEntity.authId );
        try {
            await this.setCurrentState( this.loadingState );

            if( this.authenticatedEntity.authId.trim().length === EmptyCount ||
                this.authenticatedEntity.authenticatedEntityCollectionName.trim().length === EmptyCount ||
                this.authenticatedEntity.authorizations.length === EmptyCount ) {
                throw new Error( "Authenticated entity is missing its identity or access grants" );
            }

            const databaseFactory = databaseServiceFactory!.get( this.application.sessionId )!.databaseFactory( DatabasePlatforms.Rest, sipxRestDatabaseName );
            const collectionName = this.authenticatedEntity.authenticatedEntityCollectionName;
            const collection = databaseFactory?.collectionDatabaseFromCollectionName( collectionName );
            if( databaseFactory == null || collection == null ) {
                throw new Error( "Authenticated entity collection is unavailable" );
            }

            const entityUri = databaseFactory.uriFromCollectionName(
                collectionName,
                this.authenticatedEntity.authId,
                collection.databaseManager
            );
            const entity = databaseFactory.newDocumentFromUri( entityUri ) as SipxUser | undefined;
            if( entity == null ) {
                throw new Error( "Authenticated entity was not found" );
            }
            await entity.read();

            if( authenticationServiceFactory!.get( this.application.sessionId )!.authenticatedEntity() !== this.authenticatedEntity ) {
                throw new Error( "Authenticated entity changed while loading its model" );
            }

            this.application.setCurrentEntity( entity );
            return this.finishState;
        } catch( error ) {
            log.warn( "Error loading current entity", error );
            this.setError( error instanceof Error ? error : new Error( "Unable to load current entity" ) );
            return this.failedState;
        } finally {
            log.traceOut( "LoadCurrentEntity.loadEntity()" );
        }
    }

    private readonly application: SipxClientApplication;

    private readonly authenticatedEntity: AuthenticatedEntity;

    protected readonly startState: AbstractState;
    protected readonly loadingState: AbstractState;
    protected readonly finishState: AbstractState;
    protected readonly failedState: AbstractState;
}
