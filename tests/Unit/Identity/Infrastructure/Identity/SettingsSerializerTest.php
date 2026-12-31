<?php

declare(strict_types=1);

namespace App\Tests\Unit\Identity\Infrastructure\Identity;

use App\Identity\Domain\Design;
use App\Identity\Domain\Exception\InvalidSettings;
use App\Identity\Domain\Exception\InvalidThemeColor;
use App\Identity\Domain\Exception\UnknownTimezone;
use App\Identity\Domain\IconSet;
use App\Identity\Domain\Language;
use App\Identity\Domain\Settings;
use App\Identity\Domain\Theme;
use App\Identity\Infrastructure\Identity\SettingsSerializer;
use App\Identity\Infrastructure\Identity\ThemeDenormalizer;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class SettingsSerializerTest extends TestCase
{
    public function testEverySettingSurvivesBeingStored(): void
    {
        $settings = self::chosen();
        $defaults = get_object_vars(new Settings());
        foreach (get_object_vars($settings) as $name => $value) {
            self::assertNotEquals($defaults[$name], $value, \sprintf('Give "%s" a value other than its default in this test.', $name));
        }

        self::assertEquals($settings, new SettingsSerializer()->read(json_decode(json_encode($settings, \JSON_THROW_ON_ERROR), true)));
    }

    public function testASettingThatWasNeverStoredHasItsDefault(): void
    {
        self::assertEquals(new Settings(adhdMode: true), new SettingsSerializer()->read(['adhdMode' => true]));
        self::assertEquals(new Settings(), new SettingsSerializer()->read([]));
    }

    public function testAStoredSettingThatNoLongerExistsIsIgnored(): void
    {
        self::assertEquals(new Settings(), new SettingsSerializer()->read(['retired' => 'value']));
    }

    public function testAStoredTimezoneTheServerNoLongerKnowsTakesItsDefault(): void
    {
        self::assertEquals(new Settings(adhdMode: true), new SettingsSerializer()->read(['timezone' => 'Mars/Olympus', 'adhdMode' => true]));
    }

    public function testEachStoredValueThatIsNoLongerValidTakesItsDefault(): void
    {
        $stored = [
            'language' => 'de', 'theme' => ['background' => 'white', 'accent' => '#93bb6c'], 'design' => 'brutalist',
            'icons' => null, 'mysteries' => 'maybe', 'adhdMode' => true,
        ];

        self::assertEquals(new Settings(adhdMode: true), new SettingsSerializer()->read($stored));
    }

    public function testTheThemeIsBuiltByItsOwnDenormalizer(): void
    {
        $denormalizer = new ThemeDenormalizer();

        self::assertSame([Theme::class => true], $denormalizer->getSupportedTypes(null));
        self::assertTrue($denormalizer->supportsDenormalization([], Theme::class));
        self::assertFalse($denormalizer->supportsDenormalization([], Settings::class));
    }

    public function testAChangeLeavesTheOtherSettingsAlone(): void
    {
        $edited = new SettingsSerializer()->edit(self::chosen(), ['design' => 'classic', 'theme' => null]);

        self::assertEquals(new Settings('Asia/Tokyo', Language::French, null, Design::Classic, IconSet::Phosphor, true, true), $edited);
    }

    /** @return iterable<string, array{array<mixed>}> */
    public static function invalidChanges(): iterable
    {
        yield 'unknown setting' => [['unknown' => true]];
        yield 'not named' => [[true]];
        yield 'wrong type' => [['adhdMode' => 'maybe']];
        yield 'empty' => [['adhdMode' => null]];
        yield 'unknown choice' => [['design' => 'brutalist']];
        yield 'unknown language' => [['language' => 'de']];
        yield 'half a theme' => [['theme' => ['background' => '#1d201b']]];
        yield 'not a theme' => [['theme' => 'night']];
        yield 'timezone that is not text' => [['timezone' => 2]];
    }

    /** @param array<mixed> $changes */
    #[DataProvider('invalidChanges')]
    public function testRefusesAnInvalidChange(array $changes): void
    {
        $this->expectExceptionObject(new InvalidSettings());

        new SettingsSerializer()->edit(new Settings(), $changes);
    }

    public function testASettingRefusesItsOwnInvalidValues(): void
    {
        try {
            new SettingsSerializer()->edit(new Settings(), ['timezone' => 'Mars/Olympus']);
            self::fail();
        } catch (UnknownTimezone) {
        }

        $this->expectExceptionObject(new InvalidThemeColor('white'));

        new SettingsSerializer()->edit(new Settings(), ['theme' => ['background' => 'white', 'accent' => '#93bb6c']]);
    }

    private static function chosen(): Settings
    {
        return new Settings('Asia/Tokyo', Language::French, new Theme('#1d201b', '#93bb6c'), Design::Cozy, IconSet::Phosphor, true, true);
    }
}
