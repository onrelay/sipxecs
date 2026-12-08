export type AgentActionPlan = {
    summary: string;
    changes: {
        target: string;
        before?: string;
        after: string;
    }[];
    risk: "low" | "medium" | "high";
};

export type AgentActionResult = {
    ok: boolean;
    summary: string;
};

export interface AgentAction {
    readonly type: string;
    readonly description: string;

    plan( config: unknown ): Promise<AgentActionPlan>;

    apply( config: unknown, plan: AgentActionPlan ): Promise<AgentActionResult>;
}
