<?php

declare(strict_types=1);

namespace App\Gamification\Application\UnplantMoss;

use App\Gamification\Domain\Greenhouse\GreenhouseRepository;
use App\Identity\Application\CurrentUser;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;

final readonly class UnplantMossHandler
{
    public function __construct(
        private CurrentUser $currentUser,
        private GreenhouseRepository $greenhouses,
        private AtomicChange $atomicChange,
        private Transaction $transaction,
    ) {
    }

    public function __invoke(int $pot): void
    {
        $this->atomicChange->apply(function () use ($pot): void {
            $this->greenhouses->lockedOf($this->currentUser->get())->unplant($pot);
            $this->transaction->commit();
        });
    }
}
