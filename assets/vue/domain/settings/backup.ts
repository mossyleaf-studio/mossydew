export interface Backup {
    task?: unknown;
    project?: unknown;
    boards?: unknown;
}

export interface ImportReport {
    imported: number;
    skipped: number;
    projects: number;
}

export const IMPORT_LIMIT_MIB = 16;

export function readBackup(text: string): Backup | null {
    let parsed: (Backup & { data?: Backup | null }) | null;
    try {
        parsed = JSON.parse(text);
    } catch {
        return null;
    }
    if (parsed === null) return null;
    const { task, project, boards } = parsed.data ?? parsed;

    return { task, project, boards };
}

export const tooLarge = (backup: Backup) => new Blob([JSON.stringify(backup)]).size > IMPORT_LIMIT_MIB * 1024 * 1024;
