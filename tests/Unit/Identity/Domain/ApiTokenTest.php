<?php

declare(strict_types=1);

namespace App\Tests\Unit\Identity\Domain;

use App\Identity\Domain\ApiToken;
use App\Identity\Domain\Exception\EmptyApiTokenName;
use App\Identity\Domain\User;
use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

final class ApiTokenTest extends TestCase
{
    #[TestWith([''])]
    #[TestWith(['   '])]
    #[TestWith(["\u{00A0}"])]
    public function testRefusesAnEmptyName(string $name): void
    {
        $now = new \DateTimeImmutable('2026-10-06 08:00 UTC');
        $owner = User::join('account-1', 'louis@example.com', 'Louis', 'Europe/Paris', $now);

        $this->expectExceptionObject(new EmptyApiTokenName());

        ApiToken::issue($owner, $name, 'mdp_secret', $now);
    }
}
