<?php

declare(strict_types=1);

namespace App\Gamification\Application\UpgradeFacility;

use App\Gamification\Application\AchievementCheck;
use App\Gamification\Domain\Greenhouse\Facility;
use App\Gamification\Domain\Greenhouse\GreenhouseRepository;
use App\Identity\Application\CurrentUser;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;

final readonly class UpgradeFacilityHandler
{
    public function __construct(
        private CurrentUser $currentUser,
        private GreenhouseRepository $greenhouses,
        private AtomicChange $atomicChange,
        private Transaction $transaction,
        private AchievementCheck $achievements,
    ) {
    }

    public function __invoke(Facility $facility, int $level): void
    {
        $this->atomicChange->apply(function () use ($facility, $level): void {
            $this->greenhouses->lockedOf($this->currentUser->get())->upgrade($facility, $level);
            $this->transaction->commit();
        });
        ($this->achievements)();
    }
}
