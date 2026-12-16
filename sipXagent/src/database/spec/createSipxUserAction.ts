import type { SipxUser } from "@sipxdao";
import type { AgentActionPlan } from "../../sdk/spec/agentAction";

export interface CreateSipxUserAction {
    plan( user: SipxUser ): Promise<AgentActionPlan>;

    apply( user: SipxUser, plan: AgentActionPlan ): Promise<SipxUser>;
}
