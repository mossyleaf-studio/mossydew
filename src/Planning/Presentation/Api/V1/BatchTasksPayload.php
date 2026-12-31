<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api\V1;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class BatchTasksPayload
{
    public const int MAX_OPERATIONS = 200;

    /**
     * @param array<mixed> $operations
     */
    public function __construct(
        #[Assert\Type('list', message: 'batch.size')]
        #[Assert\Count(min: 1, max: self::MAX_OPERATIONS, minMessage: 'batch.size', maxMessage: 'batch.size')]
        public array $operations = [],
    ) {
    }
}
