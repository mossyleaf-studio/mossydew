<?php

declare(strict_types=1);

namespace App\Tests\Functional\Identity\Infrastructure\Persistence;

use App\Tests\Support\ActsAsUser;
use App\Tests\Support\RunsMigrations;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class SettingsMigrationTest extends WebTestCase
{
    use ActsAsUser;
    use RunsMigrations;

    private const string MIGRATION = 'DoctrineMigrations\\Version20261228000000';

    public function testEverySettingSurvivesUpDownAndUpAgain(): void
    {
        $empty = self::createUser()->id()->toRfc4122();
        $filled = self::createUser()->id()->toRfc4122();
        self::migrate(self::MIGRATION, 'down');
        self::database()->executeStatement(<<<'SQL'
            UPDATE app_user SET timezone = 'Asia/Tokyo', language = 'fr', theme_background = '#1d201b', theme_accent = '#93bb6c',
                design = 'cozy', icon_set = 'phosphor', plays_mysteries = true, adhd_mode = true
            WHERE id = ?
            SQL, [$filled]);
        $columns = self::columns();

        self::migrate(self::MIGRATION, 'up');

        $settings = self::settings();
        self::assertEquals(['timezone' => 'Europe/Paris', 'language' => null, 'theme' => null, 'design' => 'classic', 'icons' => 'lucide', 'mysteries' => false, 'adhdMode' => false], $settings[$empty]);
        self::assertEquals(['timezone' => 'Asia/Tokyo', 'language' => 'fr', 'theme' => ['background' => '#1d201b', 'accent' => '#93bb6c'], 'design' => 'cozy', 'icons' => 'phosphor', 'mysteries' => true, 'adhdMode' => true], $settings[$filled]);

        self::migrate(self::MIGRATION, 'down');
        self::assertSame($columns, self::columns());

        self::migrate(self::MIGRATION, 'up');
        self::assertSame($settings, self::settings());
    }

    /**
     * @return list<array<string, mixed>>
     */
    private static function columns(): array
    {
        return self::database()->fetchAllAssociative('SELECT id, timezone, language, theme_background, theme_accent, design, icon_set, plays_mysteries, adhd_mode FROM app_user ORDER BY id');
    }

    /**
     * @return array<string, mixed>
     */
    private static function settings(): array
    {
        $settings = [];
        foreach (self::database()->fetchAllKeyValue('SELECT id, settings FROM app_user ORDER BY id') as $id => $stored) {
            self::assertIsString($stored);
            $settings[(string) $id] = json_decode($stored, true);
        }

        return $settings;
    }
}
