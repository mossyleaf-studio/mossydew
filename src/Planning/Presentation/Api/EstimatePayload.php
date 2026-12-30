<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api;

final readonly class EstimatePayload
{
    public function __construct(public ?int $minutes = null)
    {
    }
}
