<?php

declare(strict_types=1);

namespace App\Shared\Domain;

final class PlainText
{
    public const string ACCEPTED = '/^[^\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x{9F}]*+$/u';

    public static function isBlank(string $text): bool
    {
        return 1 === preg_match('/^\s*+$/u', self::of($text));
    }

    public static function of(string $text): string
    {
        return (string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]|\xC2[\x80-\x9F]/', '', $text);
    }
}
