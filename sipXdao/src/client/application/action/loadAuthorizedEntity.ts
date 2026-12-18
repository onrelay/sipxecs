import { Authentication, authenticationServiceFactory } from "@dao/authentication";
import { AbstractState, AbstractStateMachine, log, State } from "@dao/common";
import { DatabasePlatforms, databaseServiceFactory } from "@dao/database";
import { SipxUserImpl } from "../../../database/base/sipxUserImpl";
import { sipxRestDatabaseName } from "../../../database/backends/rest/sipxRestDatabaseManager";
import { SipxClientApplication } from "../sipxClientApplication";

export const EmptyCount = 0;

export const LoadAuthorizedEntityStates = {
    Start: "Start",
    Loading: "Loading",
    Finish: "Finish",
    Failed: "Failed"
} as const;

export class LoadAuthorizedEntity extends AbstractStateMachine {

    private static BaseState = class extends AbstractState {
        constructor( params: { name: string; stateMachine: LoadAuthorizedEntity } ) {
            super( params );
            this.action = params.stateMachine;
        }

        readonly action: LoadAuthorizedEntity;
    }

    private static StartState = class extends LoadAuthorizedEntity.BaseState {
        load = async (): Promise<State> => this.action.loadingState;
    }

    private static FailedState = class extends LoadAuthorizedEntity.BaseState {
        retry = async (): Promise<State> => this.action.loadingState;
    }

    private static FinishState = class extends AbstractState {
    }

    private static LoadingState = class extends LoadAuthorizedEntity.BaseState {
        protected override async onEnter(): Promise<State> {
            return this.action.loadEntity();
        }
    }

    constructor( application: SipxClientApplication, authentication: Authentication ) {
        super( { name: "loadAuthorizedEntity" } );
        this.application = application;
        this.authentication = authentication;
        this.startState = new LoadAuthorizedEntity.StartState( { name: LoadAuthorizedEntityStates.Start, stateMachine: this } );
        this.loadingState = new LoadAuthorizedEntity.LoadingState( { name: LoadAuthorizedEntityStates.Loading, stateMachine: this } );
        this.finishState = new LoadAuthorizedEntity.FinishState( { name: LoadAuthorizedEntityStates.Finish, stateMachine: this } );
        this.failedState = new LoadAuthorizedEntity.FailedState( { name: LoadAuthorizedEntityStates.Failed, stateMachine: this } );
    }

    private async loadEntity(): Promise<State> {
        log.traceIn( "LoadAuthorizedEntity.loadEntity()", this.authentication.authId );
        try {
            if( this.authentication.authId.trim().length === EmptyCount ||
                !SipxUserImpl.isValidSipxUserId( this.authentication.authId ) ||
                this.authentication.authorizedEntityCollectionName.trim().length === EmptyCount ) {
                throw new Error( "Authenticated entity is missing its identity" );
            }

            const databaseService = databaseServiceFactory.get( this.application.sessionId );
            const databaseFactory = databaseService?.databaseFactory( DatabasePlatforms.Rest, sipxRestDatabaseName );
            const collectionName = this.authentication.authorizedEntityCollectionName;
            const collection = databaseFactory?.collectionDatabaseFromCollectionName( collectionName );
            if( databaseService == null || databaseFactory == null || collection == null ) {
                throw new Error( "Authenticated entity collection is unavailable" );
            }

            const entityUri = databaseFactory.uriFromCollectionName(
                collectionName,
                this.authentication.authId
            );
            const entity = databaseFactory.newDocumentFromUri( entityUri );
            if( !(entity instanceof SipxUserImpl) ) {
                throw new Error( "Authenticated entity is not a sipX user" );
            }
            try {
                if( authenticationServiceFactory.get( this.application.sessionId )?.authentication() !== this.authentication ) {
                    throw new Error( "Authenticated entity changed while loading its model" );
                }
                await databaseService.setAuthorizedEntity( entity );
                if( authenticationServiceFactory.get( this.application.sessionId )?.authentication() !== this.authentication ||
                    databaseService.authorizedEntity() !== entity ) {
                    throw new Error( "Authenticated entity changed while loading its model" );
                }
                await entity.read();

                if( authenticationServiceFactory.get( this.application.sessionId )?.authentication() !== this.authentication ||
                    databaseService.authorizedEntity() !== entity ) {
                    throw new Error( "Authenticated entity changed while loading its model" );
                }
            } catch( error ) {
                if( databaseService.authorizedEntity() === entity ) {
                    await databaseService.setAuthorizedEntity( undefined );
                    this.application.setAuthorizedEntity( undefined );
                }
                throw error;
            }

            this.application.setAuthorizedEntity( entity );
            return this.finishState;
        } catch( error ) {
            log.warn( "Error loading authorized entity", error );
            this.setError( error instanceof Error ? error : new Error( "Unable to load authorized entity" ) );
            return this.failedState;
        } finally {
            log.traceOut( "LoadAuthorizedEntity.loadEntity()" );
        }
    }

    private readonly application: SipxClientApplication;

    private readonly authentication: Authentication;

    protected readonly startState: AbstractState;
    protected readonly loadingState: AbstractState;
    protected readonly finishState: AbstractState;
    protected readonly failedState: AbstractState;
}
