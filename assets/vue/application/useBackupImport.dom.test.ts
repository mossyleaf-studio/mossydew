import { afterEach, describe, expect, it, vi } from 'vitest';
import { useBackupImport } from './useBackupImport.ts';
import { useToast } from './useToast.ts';
import { fakeServer } from './fakeServer.ts';

const IMPORT = 'POST /api/imports/super-productivity';
const file = (text: string) => new File([text], 'backup.json');
const toasts = () => useToast().toasts.map((toast) => [toast.type, toast.message]);

describe('useBackupImport', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        useToast().toasts.splice(0);
    });

    it('sends the three parts, running until the server answers', async () => {
        const server = fakeServer();
        const { importing, importBackup } = useBackupImport();

        const done = importBackup(file(JSON.stringify({ data: { task: 1, other: 2 } })));
        const call = await server.next(IMPORT);
        expect(call.body).toEqual({ task: 1 });
        expect(importing.value).toBe(true);
        call.answer(200, { imported: 2, skipped: 1, projects: 1 });
        await done;

        expect(importing.value).toBe(false);
        expect(toasts()).toEqual([['success', expect.stringContaining('2')]]);
    });

    it.each([
        ['nope', 'This file is not a Super Productivity backup.'],
        [JSON.stringify({ task: 'a'.repeat(16 * 1024 * 1024) }), expect.stringContaining('16')],
    ])('sends nothing for a refused file', async (text, message) => {
        const server = fakeServer();
        const { importing, importBackup } = useBackupImport();

        await importBackup(file(text));

        expect(server.waiting()).toBe(0);
        expect(importing.value).toBe(false);
        expect(toasts()).toEqual([['error', message]]);
    });

    it.each([422, 0])('says why the server did not take it (%i)', async (status) => {
        const server = fakeServer();
        const { importBackup } = useBackupImport();

        const done = importBackup(file('{}'));
        (await server.next(IMPORT)).answer(status, { detail: 'Refused here' });
        await done;

        expect(toasts()).toEqual([['error', expect.not.stringContaining('not a Super Productivity')]]);
    });
});
