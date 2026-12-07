<?php

declare(strict_types=1);

namespace App\Application\Planning\WrapUpDay;

final readonly class WrappedUpDay
{
    /**
     * @param list<string> $ids
     */
    public function __construct(
        public string $date,
        public array $ids,
    ) {
    }
}
