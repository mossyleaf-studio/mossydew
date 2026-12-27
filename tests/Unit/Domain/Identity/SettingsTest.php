<?php

declare(strict_types=1);

namespace App\Tests\Unit\Domain\Identity;

use App\Domain\Identity\Design;
use App\Domain\Identity\Exception\UnknownTimezone;
use App\Domain\Identity\IconSet;
use App\Domain\Identity\Settings;
use App\Domain\Identity\User;
use PHPUnit\Framework\TestCase;

final class SettingsTest extends TestCase
{
    public function testANewUserStartsFromTheDefaultsInTheirTimezone(): void
    {
        $settings = $this->user('Asia/Tokyo')->settings();

        self::assertEquals(new Settings('Asia/Tokyo'), $settings);
        self::assertSame([null, null, Design::Classic, IconSet::Lucide, false, false], [$settings->language, $settings->theme, $settings->design, $settings->icons, $settings->mysteries, $settings->adhdMode]);
    }

    public function testAUserKeepsTheSettingsTheyChose(): void
    {
        $user = $this->user('Europe/Paris');
        $chosen = new Settings('Asia/Tokyo', mysteries: true);

        $user->configure($chosen);

        self::assertSame($chosen, $user->settings());
        self::assertSame('Asia/Tokyo', $user->zone()->getName());
    }

    public function testRejectsAnUnknownTimezone(): void
    {
        $this->expectExceptionObject(new UnknownTimezone('Mars/Olympus'));

        new Settings('Mars/Olympus');
    }

    public function testKeepsATimezoneThatWasRenamedSinceItWasChosen(): void
    {
        self::assertSame('Asia/Calcutta', new Settings('Asia/Calcutta')->timezone);
    }

    private function user(string $timezone): User
    {
        return User::join('account', 'louis@example.com', 'Louis', $timezone, new \DateTimeImmutable('2026-10-06 09:00'));
    }
}
