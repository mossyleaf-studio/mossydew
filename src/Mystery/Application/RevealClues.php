<?php

declare(strict_types=1);

namespace App\Mystery\Application;

use App\Identity\Domain\User;
use App\Mystery\Domain\InvestigationRepository;
use Symfony\Component\Uid\Ulid;

final readonly class RevealClues
{
    public function __construct(private InvestigationRepository $investigations)
    {
    }

    /**
     * @param list<Ulid> $rewarded
     */
    public function __invoke(User $owner, array $rewarded): int
    {
        if ([] === $rewarded || !$owner->settings()->mysteries) {
            return 0;
        }
        $investigation = $this->investigations->openLockedOf($owner);
        if (null === $investigation) {
            return 0;
        }
        $revealed = 0;
        foreach ($rewarded as $taskId) {
            if ($investigation->revealFor($taskId)) {
                ++$revealed;
            }
        }

        return $revealed;
    }
}
