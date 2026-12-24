<?php

declare(strict_types=1);

namespace App\Domain\Identity;

use App\Domain\Identity\Exception\EmptyApiTokenName;
use App\Domain\Planning\Injust\InjustLink;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Types\UlidType;
use Symfony\Component\Uid\Ulid;

#[ORM\Entity]
#[ORM\Table(name: 'api_token')]
#[ORM\UniqueConstraint(name: 'api_token_owner_name', columns: ['owner_id', 'name'])]
class ApiToken
{
    public const string PREFIX = 'mdp_';
    public const int MAX_NAME_LENGTH = 60;
    public const int MAX_EXTERNAL_ID_LENGTH = 99;
    private const string INJUST_RELEASE = 'injust release';
    private const string USE_PRECISION = '+5 minutes';

    #[ORM\Id]
    #[ORM\Column(type: UlidType::NAME, unique: true)]
    private Ulid $id;

    #[ORM\ManyToOne(targetEntity: User::class)]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $owner;

    #[ORM\Column(length: self::MAX_NAME_LENGTH)]
    private string $name;

    #[ORM\Column(length: 64, unique: true)]
    private string $hash;

    #[ORM\Column(type: 'datetime_immutable')]
    private \DateTimeImmutable $createdAt;

    #[ORM\Column(type: 'datetime_immutable', nullable: true)]
    private ?\DateTimeImmutable $lastUsedAt = null;

    private function __construct(User $owner, string $name, string $secret, \DateTimeImmutable $now)
    {
        $this->id = new Ulid();
        $this->owner = $owner;
        $this->name = self::validName($name);
        $this->hash = self::hash($secret);
        $this->createdAt = $now;
    }

    public static function issue(User $owner, string $name, string $secret, \DateTimeImmutable $now): self
    {
        return new self($owner, $name, $secret, $now);
    }

    public static function hash(string $secret): string
    {
        return hash('sha256', $secret);
    }

    public static function validName(string $name): string
    {
        $name = trim($name);
        if ('' === $name) {
            throw new EmptyApiTokenName();
        }

        return mb_substr($name, 0, self::MAX_NAME_LENGTH);
    }

    public function externalIdPrefix(): string
    {
        $name = mb_strtolower($this->name);

        return self::INJUST_RELEASE === $name ? InjustLink::PREFIX : 'api:'.substr(hash('sha256', $name), 0, 16).':';
    }

    public function markUsed(\DateTimeImmutable $now): void
    {
        if (null === $this->lastUsedAt || $now >= $this->lastUsedAt->modify(self::USE_PRECISION)) {
            $this->lastUsedAt = $now;
        }
    }

    public function lastUsedAt(): ?\DateTimeImmutable
    {
        return $this->lastUsedAt;
    }

    public function id(): Ulid
    {
        return $this->id;
    }

    public function owner(): User
    {
        return $this->owner;
    }

    public function name(): string
    {
        return $this->name;
    }

    public function createdAt(): \DateTimeImmutable
    {
        return $this->createdAt;
    }
}
