export function deleteConsequence(subtasks: number | undefined, recurs: boolean, t: (key: string, named: { count: number }, plural: number) => string, noMoreRepeats: string) {
    const parts = [
        subtasks ? t('tasks.subtasks.deletedToo', { count: subtasks }, subtasks) : null,
        recurs ? noMoreRepeats : null,
    ].filter(Boolean).join(' · ');
    return parts ? parts.charAt(0).toUpperCase() + parts.slice(1) : undefined;
}
