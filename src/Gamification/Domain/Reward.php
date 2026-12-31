<?php

declare(strict_types=1);

namespace App\Gamification\Domain;

final readonly class Reward
{
    public function __construct(
        public int $xp,
    ) {
    }

    public function plus(self $other): self
    {
        return new self($this->xp + $other->xp);
    }
}
