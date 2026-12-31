<?php

declare(strict_types=1);

namespace App\Shared\Domain;

final class OptionalText
{
    public static function of(?string $text): ?string
    {
        $text = trim(PlainText::of($text ?? ''));

        return PlainText::isBlank($text) ? null : $text;
    }
}
