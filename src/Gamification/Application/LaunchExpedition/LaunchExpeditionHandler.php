<?php

declare(strict_types=1);

namespace App\Gamification\Application\LaunchExpedition;

use App\Gamification\Application\AchievementCheck;
use App\Gamification\Application\CollectSpecies;
use App\Gamification\Application\SpeciesView;
use App\Gamification\Domain\Exception\HerbariumComplete;
use App\Gamification\Domain\Greenhouse\GreenhouseRepository;
use App\Gamification\Domain\Herbarium\SpeciesCatalog;
use App\Gamification\Domain\Herbarium\SpecimenRepository;
use App\Gamification\Domain\PlayerRepository;
use App\Identity\Application\CurrentUser;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;

final readonly class LaunchExpeditionHandler
{
    public function __construct(
        private CurrentUser $currentUser,
        private PlayerRepository $players,
        private GreenhouseRepository $greenhouses,
        private SpecimenRepository $specimens,
        private CollectSpecies $collectSpecies,
        private AtomicChange $atomicChange,
        private Transaction $transaction,
        private AchievementCheck $achievements,
    ) {
    }

    public function __invoke(): ExpeditionView
    {
        $user = $this->currentUser->get();
        $expedition = $this->atomicChange->apply(function () use ($user): ExpeditionView {
            $this->players->lockedOf($user);
            $greenhouse = $this->greenhouses->lockedOf($user);
            if (\count($this->specimens->of($user)) >= \count(SpeciesCatalog::all())) {
                throw new HerbariumComplete();
            }
            $greenhouse->fundExpedition();
            $found = ($this->collectSpecies)($user, 1)[0] ?? throw new HerbariumComplete();
            $this->transaction->commit();

            return new ExpeditionView(SpeciesView::of($found), $greenhouse->expeditionCost());
        });
        ($this->achievements)();

        return $expedition;
    }
}
