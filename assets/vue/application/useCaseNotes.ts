import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';
import { useApi } from '../infrastructure/useApi.ts';
import { useToast } from './useToast.ts';
import { clearCrosses, copyNotes, tap, type Notes } from '../domain/mysteries/notes.ts';
import { createNotesSync } from './mysteries/notesSync.ts';

interface Case {
    id: string;
    solved: boolean;
    notes: Notes;
}

export function useCaseNotes(investigation: Ref<Case | null>) {
    const api = useApi();
    const toast = useToast();
    const notes = ref<Notes | null>(null);
    const sync = createNotesSync({
        save: ({ id, notes: snapshot }: { id: string; notes: Notes }) => toast.attempt(() => api.put(`/api/mystery/investigations/${id}/notes`, snapshot)),
    });

    watch(investigation, (next, previous) => {
        const open = next !== null && !next.solved;
        const sameCase = open && next.id === previous?.id;
        if (!sameCase) sync.reset();
        if (!open) notes.value = null;
        else if (!sameCase || !sync.dirty) notes.value = copyNotes(next.notes);
    }, { immediate: true });

    function change(next: Notes) {
        notes.value = next;
        if (investigation.value) sync.edit({ id: investigation.value.id, notes: next });
    }

    const flushWhenHidden = () => {
        if (document.visibilityState === 'hidden') sync.flush();
    };

    onMounted(() => document.addEventListener('visibilitychange', flushWhenHidden));
    onBeforeUnmount(() => {
        document.removeEventListener('visibilitychange', flushWhenHidden);
        sync.flush();
    });

    return {
        notes,
        mark: (cell: number, person: number | null) => notes.value && change(tap(notes.value, cell, person)),
        clearCrosses: () => notes.value && change(clearCrosses(notes.value)),
        settle: sync.flush,
    };
}
