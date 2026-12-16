import { Service } from "../spec/service";

export const AllSessions = "ffffffff-ffff-ffff-ffff-ffffffffffff";

export class ServiceFactory<S extends Service> {

    async add( sessionId: string, service: S ): Promise<void> {
        if( sessionId.length === 0 || this.services.has( sessionId ) || this.startingSessions.has( sessionId ) ) {
            throw new Error( "Invalid or duplicate service session ID" );
        }

        this.startingSessions.add( sessionId );
        try {
            await service.start();
            this.services.set( sessionId, service );
        } finally {
            this.startingSessions.delete( sessionId );
        }
    }

    remove( sessionId: string ): boolean {
        return this.services.delete( sessionId );
    }

    get( sessionId: string = AllSessions ): S | undefined {
        return this.services.get( sessionId );
    }

    isInitialized( sessionId: string ): boolean {
        return this.services.has( sessionId );
    }

    private readonly services = new Map<string, S>();
    private readonly startingSessions = new Set<string>();
}