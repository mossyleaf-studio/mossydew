<?php

declare(strict_types=1);

namespace App\Gamification\Application\PlantMoss;

use App\Gamification\Domain\Exception\MossNotCollected;
use App\Gamification\Domain\Greenhouse\GreenhouseRepository;
use App\Gamification\Domain\Herbarium\SpeciesCatalog;
use App\Gamification\Domain\Herbarium\SpecimenRepository;
use App\Identity\Application\CurrentUser;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;
use Psr\Clock\ClockInterface;

final readonly class PlantMossHandler
{
    public function __construct(
        private CurrentUser $currentUser,
        private GreenhouseRepository $greenhouses,
        private SpecimenRepository $specimens,
        private AtomicChange $atomicChange,
        private Transaction $transaction,
        private ClockInterface $clock,
    ) {
    }

    public function __invoke(PlantMoss $command): void
    {
        $user = $this->currentUser->get();
        $specimen = $this->specimens->ofSpecies($user, SpeciesCatalog::get($command->species)) ?? throw new MossNotCollected($command->species);
        $this->atomicChange->apply(function () use ($user, $specimen, $command): void {
            $this->greenhouses->lockedOf($user)->plant($command->pot, $specimen, $this->clock->now());
            $this->transaction->commit();
        });
    }
}
