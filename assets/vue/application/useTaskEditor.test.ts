import { describe, expect, it } from 'vitest';
import type { Task } from '../domain/tasks/task.ts';
import { useTaskEditor } from './useTaskEditor.ts';

describe('useTaskEditor', () => {
    it('drops the deletion callback when another task is edited', () => {
        const editor = useTaskEditor();
        editor.edit({ id: 'parent' } as Task, { onDeleted: () => {} });

        editor.edit({ id: 'step' } as Task);

        expect(editor.state.onDeleted).toBeNull();
    });
});
