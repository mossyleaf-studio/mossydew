<?php

declare(strict_types=1);

namespace App\Domain\Planning;

use App\Domain\Planning\Exception\EmptyBrainDump;
use App\Domain\Planning\Exception\TooManyThoughts;
use App\Domain\Shared\PlainText;

final class BrainDump
{
    public const int MAX_THOUGHTS = 100;

    /**
     * @return list<string>
     */
    public static function lines(string $text): array
    {
        $lines = array_values(array_filter(
            array_map(static fn (string $line): string => preg_replace('/^\s+|\s+$/u', '', $line) ?? '', preg_split('/\r\n|\r|\n/', PlainText::of($text)) ?: []),
            static fn (string $line): bool => '' !== $line,
        ));
        if ([] === $lines) {
            throw new EmptyBrainDump();
        }
        if (\count($lines) > self::MAX_THOUGHTS) {
            throw new TooManyThoughts();
        }

        return $lines;
    }
}
