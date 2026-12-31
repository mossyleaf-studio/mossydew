<?php

declare(strict_types=1);

namespace App\Identity\Domain;

use App\Identity\Domain\Exception\EmptyDisplayName;
use App\Identity\Domain\Exception\InvalidEmail;
use App\Shared\Domain\Day;
use App\Shared\Domain\PlainText;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Types\UlidType;
use Symfony\Component\Uid\Ulid;

#[ORM\Entity]
#[ORM\Table(name: 'app_user')]
class User
{
    #[ORM\Id]
    #[ORM\Column(type: UlidType::NAME, unique: true)]
    private Ulid $id;

    #[ORM\Column(length: 180, unique: true)]
    private string $email;

    #[ORM\Column(length: 255, unique: true, nullable: true)]
    private ?string $accountId = null;

    #[ORM\Column(length: 60)]
    private string $displayName;

    #[ORM\Column(type: 'datetime_immutable')]
    private \DateTimeImmutable $createdAt;

    #[ORM\Column(type: 'settings')]
    private Settings $settings;

    #[ORM\Column(type: 'date_immutable', nullable: true)]
    private ?\DateTimeImmutable $lowEnergyOn = null;

    private function __construct(string $email, string $displayName, string $timezone, \DateTimeImmutable $now)
    {
        $this->id = new Ulid();
        $this->email = self::normalizeEmail($email);
        $this->displayName = self::validDisplayName($displayName);
        $this->createdAt = $now;
        $this->settings = new Settings($timezone);
    }

    public static function join(string $accountId, string $email, string $displayName, string $timezone, \DateTimeImmutable $now): self
    {
        $user = new self($email, $displayName, $timezone, $now);
        $user->linkAccount($accountId);

        return $user;
    }

    public static function normalizeEmail(string $email): string
    {
        $email = mb_strtolower(trim($email));
        if (false === filter_var($email, \FILTER_VALIDATE_EMAIL)) {
            throw new InvalidEmail($email);
        }

        return $email;
    }

    public function linkAccount(string $accountId): void
    {
        $this->accountId = $accountId;
    }

    public function changeEmail(string $email): void
    {
        $this->email = self::normalizeEmail($email);
    }

    public static function knowsTimezone(string $timezone): bool
    {
        return \in_array($timezone, \DateTimeZone::listIdentifiers(\DateTimeZone::ALL_WITH_BC), true);
    }

    public function configure(Settings $settings): void
    {
        $this->settings = $settings;
    }

    public function settings(): Settings
    {
        return $this->settings;
    }

    public function feelLowEnergy(bool $on, \DateTimeImmutable $now): void
    {
        $this->lowEnergyOn = $on ? $this->today($now) : null;
    }

    public function hasLowEnergy(\DateTimeImmutable $now): bool
    {
        return null !== $this->lowEnergyOn && Day::format($this->lowEnergyOn) === Day::format($this->today($now));
    }

    public function today(\DateTimeImmutable $now): \DateTimeImmutable
    {
        return Day::at($now, $this->zone());
    }

    public function zone(): \DateTimeZone
    {
        return new \DateTimeZone($this->settings->timezone);
    }

    public function id(): Ulid
    {
        return $this->id;
    }

    public function email(): string
    {
        return $this->email;
    }

    public function accountId(): ?string
    {
        return $this->accountId;
    }

    public function displayName(): string
    {
        return $this->displayName;
    }

    private static function validDisplayName(string $displayName): string
    {
        $displayName = trim(PlainText::of($displayName));
        if (PlainText::isBlank($displayName)) {
            throw new EmptyDisplayName();
        }

        return mb_substr($displayName, 0, 60);
    }
}
