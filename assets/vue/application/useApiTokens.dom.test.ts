import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { useApiTokens } from './useApiTokens.ts';
import { useToast } from './useToast.ts';
import { fakeServer } from './fakeServer.ts';

const token = { id: 't1', name: 'CI', createdAt: '2026-01-01T00:00:00Z', lastUsedAt: null };
let scope = effectScope();

async function opened() {
    const server = fakeServer();
    scope = effectScope();
    const tokens = scope.run(() => useApiTokens())!;
    (await server.next('GET /api/tokens')).answer(200, []);
    await vi.waitFor(() => expect(tokens.tokens.value).toEqual([]));

    return { server, tokens };
}

describe('useApiTokens', () => {
    afterEach(() => {
        scope.stop();
        vi.unstubAllGlobals();
        useToast().toasts.splice(0);
    });

    it('shows a new secret once, then drops it with its token', async () => {
        const { server, tokens } = await opened();
        tokens.name.value = 'CI';

        const created = tokens.create();
        void tokens.create();
        (await server.next('POST /api/tokens')).answer(201, { apiToken: token, token: 'secret' });
        await created;
        (await server.next('GET /api/tokens')).answer(200, [token]);
        await vi.waitFor(() => expect(tokens.tokens.value).toEqual([token]));

        expect(tokens.created.value?.token).toBe('secret');
        expect(tokens.name.value).toBe('');

        const revoked = tokens.revoke(token);
        (await server.next('DELETE /api/tokens/t1')).answer(204);
        await revoked;
        (await server.next('GET /api/tokens')).answer(200, []);
        await vi.waitFor(() => expect(tokens.tokens.value).toEqual([]));

        expect(tokens.created.value).toBeNull();
        expect(useToast().toasts.map((toast) => toast.type)).toEqual(['success']);
    });

    it('keeps the typed name and says why a creation failed', async () => {
        const { server, tokens } = await opened();
        tokens.name.value = 'CI';

        const created = tokens.create();
        (await server.next('POST /api/tokens')).answer(422, { violations: [{ propertyPath: 'name', title: 'Name taken' }] });
        await created;

        expect(tokens.error.value).toBe('Name taken');
        expect(tokens.name.value).toBe('CI');
        expect(tokens.saving.value).toBe(false);
    });

    it('toasts a failed revocation', async () => {
        const { server, tokens } = await opened();

        const revoked = tokens.revoke(token);
        (await server.next('DELETE /api/tokens/t1')).answer(500);
        await revoked;

        expect(useToast().toasts.map((toast) => toast.type)).toEqual(['error']);
    });
});
