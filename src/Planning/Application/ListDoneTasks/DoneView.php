<?php

declare(strict_types=1);

namespace App\Planning\Application\ListDoneTasks;

final readonly class DoneView
{
    /**
     * @param list<DoneDayView> $days
     */
    public function __construct(
        public array $days,
        public ?string $older,
    ) {
    }
}
