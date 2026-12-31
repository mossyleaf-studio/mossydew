<?php

declare(strict_types=1);

namespace App\Planning\Application\ReorderProjects;

use Symfony\Component\Uid\Ulid;

final readonly class ReorderProjects
{
    /**
     * @param list<Ulid> $projectIds
     */
    public function __construct(
        public array $projectIds,
    ) {
    }
}
