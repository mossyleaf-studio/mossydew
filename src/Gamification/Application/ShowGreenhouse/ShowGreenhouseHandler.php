<?php

declare(strict_types=1);

namespace App\Gamification\Application\ShowGreenhouse;

use App\Gamification\Domain\Greenhouse\DewPolicy;
use App\Gamification\Domain\Greenhouse\Facility;
use App\Gamification\Domain\Greenhouse\Greenhouse;
use App\Gamification\Domain\Greenhouse\GreenhouseRepository;
use App\Gamification\Domain\Greenhouse\Pot;
use App\Gamification\Domain\Herbarium\SpeciesCatalog;
use App\Gamification\Domain\Herbarium\Specimen;
use App\Gamification\Domain\Herbarium\SpecimenRepository;
use App\Identity\Application\CurrentUser;
use App\Planning\Domain\Quadrant;

final readonly class ShowGreenhouseHandler
{
    private const array QUADRANTS = [Quadrant::Schedule, Quadrant::DoFirst, Quadrant::Delegate, Quadrant::Eliminate, null];

    public function __construct(
        private CurrentUser $currentUser,
        private GreenhouseRepository $greenhouses,
        private SpecimenRepository $specimens,
        private DewPolicy $policy,
    ) {
    }

    public function __invoke(): GreenhouseView
    {
        $user = $this->currentUser->get();
        $greenhouse = $this->greenhouses->of($user);
        $specimens = $this->specimens->of($user);

        return new GreenhouseView(
            $greenhouse->dew(),
            $greenhouse->dewGathered(),
            $greenhouse->yieldTenths(),
            $greenhouse->wateringMultiplier(),
            array_map(static fn (Pot $pot): PotView => PotView::of($pot), $greenhouse->pots()),
            Facility::Glasshouse->effectAt(Facility::Glasshouse->maxLevel()),
            array_map(static fn (Facility $facility): FacilityView => FacilityView::of($facility, $greenhouse->facilities()), Facility::cases()),
            new ExpeditionOfferView($greenhouse->expeditionCost(), $greenhouse->expeditions(), \count(SpeciesCatalog::all()) - \count($specimens)),
            $this->plantable($greenhouse, $specimens),
            array_map(fn (?Quadrant $quadrant): TaskDewView => TaskDewView::of($quadrant, $this->policy->forQuadrant($quadrant, $greenhouse)), self::QUADRANTS),
        );
    }

    /**
     * @param list<Specimen> $specimens
     *
     * @return list<PlantableView>
     */
    private function plantable(Greenhouse $greenhouse, array $specimens): array
    {
        $plantable = array_map(static fn (Specimen $specimen): PlantableView => PlantableView::of($specimen->species(), $greenhouse->potOf($specimen->species())), $specimens);
        usort($plantable, static fn (PlantableView $one, PlantableView $other): int => $other->yield <=> $one->yield);

        return $plantable;
    }
}
