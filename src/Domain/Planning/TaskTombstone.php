<?php

declare(strict_types=1);

namespace App\Domain\Planning;

use App\Domain\Identity\User;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Types\UlidType;
use Symfony\Component\Uid\Ulid;

#[ORM\Entity]
#[ORM\Table(name: 'task_tombstone')]
#[ORM\Index(name: 'task_tombstone_owner_deleted', columns: ['owner_id', 'deleted_at'])]
class TaskTombstone
{
    #[ORM\Id]
    #[ORM\Column(type: UlidType::NAME, unique: true)]
    private Ulid $taskId;

    #[ORM\ManyToOne(targetEntity: User::class)]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $owner;

    #[ORM\Column(length: 120, nullable: true)]
    private ?string $externalId;

    #[ORM\Column(type: 'datetime_immutable')]
    private \DateTimeImmutable $deletedAt;

    #[ORM\Column(type: 'datetime_immutable', nullable: true)]
    private ?\DateTimeImmutable $completedAt;

    private function __construct(Task $task, \DateTimeImmutable $now)
    {
        $this->taskId = $task->id();
        $this->owner = $task->owner();
        $this->externalId = $task->externalId();
        $this->deletedAt = $now;
        $this->completedAt = $task->completedAt();
    }

    public static function of(Task $task, \DateTimeImmutable $now): self
    {
        return new self($task, $now);
    }

    public function taskId(): Ulid
    {
        return $this->taskId;
    }

    public function externalId(): ?string
    {
        return $this->externalId;
    }

    public function deletedAt(): \DateTimeImmutable
    {
        return $this->deletedAt;
    }

    public function completedAt(): ?\DateTimeImmutable
    {
        return $this->completedAt;
    }
}
