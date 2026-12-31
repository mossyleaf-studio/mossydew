<?php

declare(strict_types=1);

namespace App\Shared\Application\Changelog;

final readonly class ReleaseNotesParser
{
    private const string HEADING = '/^#{1,6}\s+(.+?)\s*$/';
    private const string ITEM = '/^[-*]\s+(?:\*\*(?<scope>[^*]+?):\*\*\s+)?(?<subject>.+?)(?:\s+\(#(?<pullRequest>\d+)\))?$/';
    private const string BREAKING = ' (**BREAKING**)';

    /**
     * @return list<NoteSection>
     */
    public function parse(string $notes): array
    {
        $titles = [''];
        $items = [[]];
        foreach (preg_split('/\R/u', $notes) ?: [] as $line) {
            $line = trim($line);
            if ('' === $line) {
                continue;
            }
            if (1 === preg_match(self::HEADING, $line, $heading)) {
                $titles[] = $heading[1];
                $items[] = [];
                continue;
            }
            $items[array_key_last($items)][] = $this->item($line);
        }

        return array_values(array_filter(
            array_map(static fn (string $title, array $inSection): NoteSection => new NoteSection($title, $inSection), $titles, $items),
            static fn (NoteSection $section): bool => [] !== $section->items,
        ));
    }

    private function item(string $line): NoteItem
    {
        $breaking = str_ends_with($line, self::BREAKING);
        $text = $breaking ? substr($line, 0, -\strlen(self::BREAKING)) : $line;
        $suffix = $breaking ? ' (BREAKING)' : '';
        if (1 !== preg_match(self::ITEM, $text, $match)) {
            return new NoteItem(null, $text.$suffix, null);
        }

        return new NoteItem('' === $match['scope'] ? null : $match['scope'], $match['subject'].$suffix, isset($match['pullRequest']) ? (int) $match['pullRequest'] : null);
    }
}
