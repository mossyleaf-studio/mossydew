<?php

declare(strict_types=1);

namespace App\Application\Planning\CompleteTask;

use App\Application\AtomicChange;
use App\Application\Gamification\AchievementCheck;
use App\Application\Gamification\CollectSpecies;
use App\Application\Gamification\GatherTaskDew;
use App\Application\Gamification\ShowPlayer\ShowPlayerHandler;
use App\Application\Gamification\SpeciesView;
use App\Application\Identity\CurrentUser;
use App\Application\Mystery\RevealClues;
use App\Application\Planning\TaskView;
use App\Application\Planning\Today;
use App\Application\Social\AdvanceGoals;
use App\Application\Transaction;
use App\Domain\Gamification\Greenhouse\DewGain;
use App\Domain\Gamification\Herbarium\Species;
use App\Domain\Gamification\PlayerRepository;
use App\Domain\Gamification\Reward;
use App\Domain\Gamification\RewardPolicy;
use App\Domain\Planning\Task;
use App\Domain\Planning\TaskRepository;
use App\Domain\Social\SharedGoalRepository;
use Symfony\Component\Uid\Ulid;

final readonly class CompleteTaskHandler
{
    public function __construct(
        private TaskRepository $tasks,
        private PlayerRepository $players,
        private CurrentUser $currentUser,
        private RewardPolicy $policy,
        private Today $today,
        private Transaction $transaction,
        private AchievementCheck $achievements,
        private ShowPlayerHandler $showPlayer,
        private ContinueSeries $continueSeries,
        private CollectSpecies $collectSpecies,
        private GatherTaskDew $gatherTaskDew,
        private AtomicChange $atomicChange,
        private AdvanceGoals $advanceGoals,
        private RevealClues $revealClues,
        private SharedGoalRepository $goals,
    ) {
    }

    public function __invoke(Ulid $id): CompletionView
    {
        $user = $this->currentUser->get();
        [$task, $reward, $leveledUpTo, $newSpecies, $dew, $goalsReached, $cluesRevealed] = $this->atomicChange->apply(
            /** @return array{Task, ?Reward, ?int, list<Species>, ?DewGain, list<string>, int} */
            function () use ($id, $user): array {
                $player = $this->players->lockedOf($user);
                $task = $this->tasks->get($id);
                $today = $this->today->date();
                $completed = $task->complete($this->today->now());

                $reward = null;
                $rewarded = [];
                foreach ($completed as $done) {
                    ($this->continueSeries)($done);
                    if (!$done->claimReward($this->today->now())) {
                        continue;
                    }
                    $rewarded[] = $done;
                    $player->recordActivity($today);
                    $earned = $this->policy->rewardFor($done, $today, $player->streak()->current);
                    $done->creditXp($earned->xp);
                    $reward = null === $reward ? $earned : $reward->plus($earned);
                }
                $levelBefore = $player->highestLevel();
                $leveledUpTo = null === $reward ? null : $player->earn($reward);
                if (null !== $leveledUpTo) {
                    $this->goals->lockedOpenOf($user);
                }
                $newSpecies = null === $leveledUpTo ? [] : ($this->collectSpecies)($player->owner(), $leveledUpTo - $levelBefore);
                $goalsReached = ($this->advanceGoals)($user, \count($rewarded));
                $dew = ($this->gatherTaskDew)($user, $rewarded);
                $cluesRevealed = ($this->revealClues)($user, $rewarded);
                $this->transaction->commit();

                return [$task, $reward, $leveledUpTo, $newSpecies, $dew, $goalsReached, $cluesRevealed];
            },
        );
        ($this->achievements)();

        $parent = $task->parent();

        return new CompletionView(
            TaskView::of($task),
            $reward,
            $dew,
            $leveledUpTo,
            array_map(static fn (Species $species): SpeciesView => SpeciesView::of($species), $newSpecies),
            ($this->showPlayer)(),
            null === $parent ? null : TaskView::of($parent),
            $goalsReached,
            $cluesRevealed,
        );
    }
}
