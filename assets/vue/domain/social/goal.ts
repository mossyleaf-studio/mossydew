export interface Goal {
    id: string;
    title: string;
    target: number;
    total: number;
    departed: number;
    endsOn: string;
    reachedAt: string | null;
    active: boolean;
    members: { id: string; displayName: string; contributed: number; me: boolean }[];
}

export interface NewGoal {
    title: string;
    target: number;
    endsOn: string | null;
    friendIds: string[];
}
