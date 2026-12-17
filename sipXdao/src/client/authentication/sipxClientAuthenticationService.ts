import { Context, log } from "@dao/common";
import { Authentication, AuthenticationClaim, AuthenticationCredentials, AuthenticationMethod } from "@dao/authentication";
import { ClientRestAuthenticationAdapter } from "@dao/client";
import { AbstractSipxAuthenticationService } from "../../authentication/abstractSipxAuthenticationService";

export class SipxClientAuthenticationService extends AbstractSipxAuthenticationService {

	constructor( context: Context, readonly baseUrl: string ) {

		super( context );

		this.adapter = new ClientRestAuthenticationAdapter( baseUrl );
	}

	protected override async onStart(): Promise<void> {
		await super.onStart();

		try {
			const response = await this.adapter.session();
			if( response.status === 401 ) {
				return;
			}
			if( !response.ok ) {
				throw new Error( "Session request failed: " + response.status );
			}

			await this.setAuthentication( await this.authenticationFromResponse( response ) );
		} catch( error ) {
			log.warn( "Unable to restore authentication session", error );
			try {
				await this.setAuthentication( undefined );
			} catch( clearError ) {
				log.warn( "Error clearing restored authentication session", clearError );
			}
			throw error;
		}
	}

	async login(
		authenticationMethod: AuthenticationMethod,
		authenticationCredentials: AuthenticationCredentials,
		onNotify: ( authentication?: Authentication ) => Promise<void>,
		clientSessionId: string
	): Promise<void> {
		let authentication: Authentication | undefined;
		try {
			const response = await this.adapter.login( authenticationMethod, authenticationCredentials, clientSessionId );

			if( response.status === 401 ) {
				await this.setAuthentication( undefined );
			}
			else if( !response.ok ) {
				throw new Error( "Authentication request failed: " + response.status );
			}
			else {
				authentication = await this.authenticationFromResponse( response );
				if( authentication.pinRequired || authentication.magicLinkRequired ) {
					await this.setAuthentication( undefined );
				}
				else {
					await this.setAuthentication( authentication );
				}
			}
		} catch( error ) {
			log.warn( "Error logging in client session", clientSessionId, error );
			const errors: unknown[] = [error];
			try {
				await this.setAuthentication( undefined );
			} catch( clearError ) {
				log.warn( "Error clearing failed client login", clientSessionId, clearError );
				errors.push( clearError );
			}
			try {
				await onNotify();
			} catch( notifyError ) {
				log.warn( "Error notifying failed client login", clientSessionId, notifyError );
				errors.push( notifyError );
			}
			if( errors.length > 1 ) {
				throw new AggregateError( errors, "Error logging in client session" );
			}
			throw error;
		}
		await onNotify( authentication );
	}

	async logout(): Promise<void> {
		try {
			const response = await this.adapter.logout();

			if( !response.ok ) {
				throw new Error( "Logout request failed: " + response.status );
			}

			await this.setAuthentication( undefined );
		} catch( error ) {
			log.warn( "Error logging out client session", error );
			throw error;
		}
	}

	private async authenticationFromResponse( response: Response ): Promise<Authentication> {
		const payload = await response.json() as Omit<Authentication, "claims"> & {
			claims: Record<string, AuthenticationClaim> | Array<[string, AuthenticationClaim]>;
		};
		const claims = Array.isArray( payload.claims )
			? new Map( payload.claims )
			: new Map( Object.entries( payload.claims ) );
		return { ...payload, claims };
	}

	private readonly adapter: ClientRestAuthenticationAdapter;
}
