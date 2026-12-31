<?php

declare(strict_types=1);

namespace App\Progress\Application\CompleteTask;

use App\Gamification\Application\PlayerView;
use App\Gamification\Application\SpeciesView;
use App\Gamification\Domain\Greenhouse\DewGain;
use App\Gamification\Domain\Reward;
use App\Planning\Application\TaskView;

final readonly class CompletionView
{
    /**
     * @param list<SpeciesView> $newSpecies
     * @param list<string>      $goalsReached
     */
    public function __construct(
        public TaskView $task,
        public ?Reward $reward,
        public ?DewGain $dew,
        public ?int $leveledUpTo,
        public array $newSpecies,
        public PlayerView $player,
        public ?TaskView $parent = null,
        public array $goalsReached = [],
        public int $cluesRevealed = 0,
    ) {
    }
}
