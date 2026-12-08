export type AgentDefinition = {
    id: string;
    name: string;
    description?: string;
    checks: {
        type: string;
        config?: unknown;
    }[];
    actions: {
        type: string;
        config?: unknown;
    }[];
};
