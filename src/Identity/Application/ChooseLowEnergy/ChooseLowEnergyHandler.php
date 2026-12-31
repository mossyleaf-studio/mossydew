<?php

declare(strict_types=1);

namespace App\Identity\Application\ChooseLowEnergy;

use App\Identity\Application\CurrentUser;
use App\Shared\Application\Transaction;
use Psr\Clock\ClockInterface;

final readonly class ChooseLowEnergyHandler
{
    public function __construct(
        private CurrentUser $currentUser,
        private ClockInterface $clock,
        private Transaction $transaction,
    ) {
    }

    public function __invoke(bool $on): void
    {
        $this->currentUser->get()->feelLowEnergy($on, $this->clock->now());
        $this->transaction->commit();
    }
}
