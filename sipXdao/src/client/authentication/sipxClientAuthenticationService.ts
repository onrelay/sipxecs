import { Context } from "@dao/common";
import { AuthenticatedEntity, AuthenticationClaim, AuthenticationCredentials, AuthenticationMethod } from "@dao/authentication";
import { ClientRestAuthenticationAdapter } from "@dao/client";
import { AbstractSipxAuthenticationService } from "../../authentication/abstractSipxAuthenticationService";

export class SipxClientAuthenticationService extends AbstractSipxAuthenticationService {

	constructor( context: Context, readonly baseUrl: string ) {

		super( context );

		this.adapter = new ClientRestAuthenticationAdapter( baseUrl );
	}

	async login(
		authenticationMethod: AuthenticationMethod,
		authenticationCredentials: AuthenticationCredentials,
		_onNotify: ( authenticatedEntity?: AuthenticatedEntity ) => Promise<void>
	): Promise<void> {

		const response = await this.adapter.login( authenticationMethod, authenticationCredentials );

		if( response.status === 401 ) {
			this.setAuthenticatedEntity( undefined );
			await _onNotify();
			return;
		}

		if( !response.ok ) {
			throw new Error( `Authentication request failed: ${response.status}` );
		}

		const payload = await response.json() as Omit<AuthenticatedEntity, "claims"> & {
			claims: Record<string, AuthenticationClaim> | Array<[string, AuthenticationClaim]>;
		};
		const claims = Array.isArray( payload.claims )
			? new Map( payload.claims )
			: new Map( Object.entries( payload.claims ) );
		const authenticatedEntity: AuthenticatedEntity = { ...payload, claims };

		if( authenticatedEntity.pinRequired || authenticatedEntity.magicLinkRequired ) {
			this.setAuthenticatedEntity( undefined );
		}
		else {
			this.setAuthenticatedEntity( authenticatedEntity );
		}

		await _onNotify( authenticatedEntity );
	}

	async logout(): Promise<void> {

		const response = await this.adapter.logout();

		if( !response.ok ) {
			throw new Error( `Logout request failed: ${response.status}` );
		}

		this.setAuthenticatedEntity( undefined );
	}

	private readonly adapter: ClientRestAuthenticationAdapter;
}
