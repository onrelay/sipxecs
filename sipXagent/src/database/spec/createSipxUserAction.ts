export type CreateSipxUserRequest = {
    userName: string;
    firstName?: string;
    lastName?: string;
    emailAddress?: string;
    pin?: string;
    sipPassword?: string;
};

export type CreateSipxUserPlan = {
    summary: string;
    userName: string;
    risk: "low";
};

export type CreateSipxUserResult = {
    ok: boolean;
    uri?: string;
    summary: string;
};

export interface CreateSipxUserAction {
    plan( request: CreateSipxUserRequest ): Promise<CreateSipxUserPlan>;

    apply( request: CreateSipxUserRequest, plan: CreateSipxUserPlan ): Promise<CreateSipxUserResult>;
}
