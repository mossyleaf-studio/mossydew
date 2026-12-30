import { describeError } from './describeError.ts';
import { useToast } from './useToast.ts';

export async function attempt<T>(action: () => Promise<T>) {
    try {
        return await action();
    } catch (error) {
        useToast().error(describeError(error));
        return null;
    }
}
