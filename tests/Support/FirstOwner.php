<?php

declare(strict_types=1);

namespace App\Tests\Support;

use App\Identity\Domain\User;
use Symfony\Component\Uid\Ulid;

final readonly class FirstOwner
{
    public function __construct(
        public User $user,
        public User $friend,
        public Ulid $project,
        public Ulid $task,
        public Ulid $goal,
        public Ulid $apiToken,
    ) {
    }
}
