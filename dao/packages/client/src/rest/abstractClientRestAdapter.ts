export class AbstractClientRestAdapter {

    constructor( baseUrl: string ) {
        this._baseUrl = baseUrl.replace( /\/$/, "" );
    }

    protected url( uri: string ): string {
        return `${this._baseUrl}/${uri.replace( /^\//, "" )}`;
    }

    private readonly _baseUrl: string;
}