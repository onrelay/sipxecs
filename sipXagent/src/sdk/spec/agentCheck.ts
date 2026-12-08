export type AgentCheckStatus = "ok" | "warn" | "fail";

export type AgentMetric = {
    name: string;
    value: number;
    unit?: string;
};

export type AgentCheckResult = {
    status: AgentCheckStatus;
    summary: string;
    metrics?: AgentMetric[];
    evidence?: string[];
};

export interface AgentCheck {
    readonly type: string;
    readonly description: string;

    run( config: unknown ): Promise<AgentCheckResult>;
}
