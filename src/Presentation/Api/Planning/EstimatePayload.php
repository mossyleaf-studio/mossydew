<?php

declare(strict_types=1);

namespace App\Presentation\Api\Planning;

final readonly class EstimatePayload
{
    public function __construct(public ?int $minutes = null)
    {
    }
}
