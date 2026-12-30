import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useClipboard } from './useClipboard.ts';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('../../application/useToast.ts', () => ({ useToast: () => toast }));

describe('useClipboard', () => {
    const writeText = vi.fn();
    let copy: (text: string, successMessage: string) => Promise<void>;

    beforeEach(() => {
        vi.resetAllMocks();
        vi.stubGlobal('navigator', { clipboard: { writeText } });
        ({ copy } = useClipboard());
    });

    afterEach(() => vi.unstubAllGlobals());

    it('writes the text and says so', async () => {
        await copy('secret', 'copied');

        expect(writeText).toHaveBeenCalledWith('secret');
        expect(toast.success).toHaveBeenCalledWith('copied');
        expect(toast.error).not.toHaveBeenCalled();
    });

    it('says the copy failed when the browser refuses it', async () => {
        writeText.mockRejectedValue(new Error('denied'));

        await copy('secret', 'copied');

        expect(toast.error).toHaveBeenCalledWith('common.copyFailed');
        expect(toast.success).not.toHaveBeenCalled();
    });

    it('says the copy failed when there is no clipboard', async () => {
        vi.stubGlobal('navigator', {});

        await copy('secret', 'copied');

        expect(toast.error).toHaveBeenCalledWith('common.copyFailed');
        expect(toast.success).not.toHaveBeenCalled();
    });

    it('tries again after a refusal', async () => {
        writeText.mockRejectedValueOnce(new Error('denied'));

        await copy('secret', 'copied');
        await copy('secret', 'copied');

        expect(writeText).toHaveBeenCalledTimes(2);
        expect(toast.error).toHaveBeenCalledOnce();
        expect(toast.success).toHaveBeenCalledOnce();
    });
});
