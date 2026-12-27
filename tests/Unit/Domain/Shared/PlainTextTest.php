<?php

declare(strict_types=1);

namespace App\Tests\Unit\Domain\Shared;

use App\Domain\Shared\PlainText;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

final class PlainTextTest extends TestCase
{
    #[DataProvider('controlCharacters')]
    public function testAControlCharacterIsRemovedAndNothingAfterItIsLost(int $codePoint): void
    {
        $control = (string) mb_chr($codePoint);

        self::assertSame('ab', PlainText::of("a{$control}b"));
        self::assertSame(0, preg_match(PlainText::ACCEPTED, "a{$control}b"));
    }

    /**
     * @return iterable<string, array{int}>
     */
    public static function controlCharacters(): iterable
    {
        foreach ([...range(0x00, 0x1F), ...range(0x7F, 0x9F)] as $codePoint) {
            if (!\in_array($codePoint, [0x09, 0x0A, 0x0D], true)) {
                yield \sprintf('U+%04X', $codePoint) => [$codePoint];
            }
        }
    }

    public function testEverythingElseIsUnchanged(): void
    {
        $text = " \tÅ été\r\n苔を育てる\n\u{00A0}©\u{2028}👩\u{200D}👩\u{200D}👧 🇫🇷 ";

        self::assertSame($text, PlainText::of($text));
        self::assertSame(1, preg_match(PlainText::ACCEPTED, $text));
    }

    public function testInvalidUtf8IsNeverEmptiedNorAccepted(): void
    {
        self::assertSame("a\xFFb", PlainText::of("a\xFF\0b"));
        self::assertFalse(preg_match(PlainText::ACCEPTED, "a\xFFb"));
    }

    #[TestWith([''])]
    #[TestWith([" \t\r\n"])]
    #[TestWith(["\u{00A0}"])]
    #[TestWith(["\u{202F}\u{3000}\u{2028}"])]
    #[TestWith(["\0\u{0085}\x7F"])]
    #[TestWith([" \u{0001}\u{00A0}\n"])]
    public function testSpacesAndControlCharactersAreBlank(string $text): void
    {
        self::assertTrue(PlainText::isBlank($text));
    }

    #[TestWith(['a'])]
    #[TestWith(["\u{00A0}a\u{3000}"])]
    #[TestWith(["\u{200B}"])]
    #[TestWith(["\xFF"])]
    #[TestWith(["\u{00A0}\xFF"])]
    public function testAnyOtherCharacterIsNotBlank(string $text): void
    {
        self::assertFalse(PlainText::isBlank($text));
    }
}
