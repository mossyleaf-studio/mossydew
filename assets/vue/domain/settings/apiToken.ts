export interface ApiToken {
    id: string;
    name: string;
    createdAt: string;
    lastUsedAt: string | null;
}

export interface CreatedApiToken {
    apiToken: ApiToken;
    token: string;
}
