import type { Goal } from './goal.ts';

export interface Friend {
    id: string;
    displayName: string;
    level: number;
    xp: number;
    streak: number;
    bestStreak: number;
    speciesCollected: number;
    since: string;
}

export interface FriendList {
    friends: Friend[];
    goals: Goal[];
}

export interface InviteToken {
    token: string;
}

export interface Invitation {
    inviter: string;
    expiresAt: string;
}
