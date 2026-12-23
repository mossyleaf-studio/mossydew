<?php

declare(strict_types=1);

namespace App\Tests\Unit\Domain\Identity;

use App\Domain\Identity\Exception\InvalidThemeColor;
use App\Domain\Identity\Theme;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class ThemeTest extends TestCase
{
    public function testColorsAreNormalized(): void
    {
        $theme = new Theme(' #F5F5F3 ', '#5B7F3A');

        self::assertSame('#f5f5f3', $theme->background);
        self::assertSame('#5b7f3a', $theme->accent);
    }

    /** @return iterable<string, array{string}> */
    public static function invalidColors(): iterable
    {
        yield 'short hex' => ['#fff'];
        yield 'no hash' => ['f5f5f3'];
        yield 'named colour' => ['white'];
        yield 'not hexadecimal' => ['#f5f5g3'];
    }

    #[DataProvider('invalidColors')]
    public function testRejectsAColorThatIsNotALongHexCode(string $color): void
    {
        $this->expectException(InvalidThemeColor::class);

        new Theme($color, '#5b7f3a');
    }

    public function testADarkBackgroundMakesADarkTheme(): void
    {
        self::assertTrue(new Theme('#1d201b', '#93bb6c')->isDark());
        self::assertFalse(new Theme('#f5f5f3', '#5b7f3a')->isDark());
        self::assertFalse(new Theme('#9a9a95', '#5b7f3a')->isDark());
    }
}
