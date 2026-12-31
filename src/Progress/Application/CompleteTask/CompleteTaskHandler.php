<?php

declare(strict_types=1);

namespace App\Progress\Application\CompleteTask;

use App\Gamification\Application\AchievementCheck;
use App\Gamification\Application\CollectSpecies;
use App\Gamification\Application\GatherTaskDew;
use App\Gamification\Application\ShowPlayer\ShowPlayerHandler;
use App\Gamification\Application\SpeciesView;
use App\Gamification\Domain\Greenhouse\DewGain;
use App\Gamification\Domain\Herbarium\Species;
use App\Gamification\Domain\PlayerRepository;
use App\Gamification\Domain\Reward;
use App\Gamification\Domain\RewardPolicy;
use App\Identity\Application\CurrentUser;
use App\Identity\Application\Today;
use App\Mystery\Application\RevealClues;
use App\Planning\Application\ContinueSeries;
use App\Planning\Application\TaskView;
use App\Planning\Domain\Task;
use App\Planning\Domain\TaskRepository;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;
use App\Social\Application\AdvanceGoals;
use App\Social\Domain\SharedGoalRepository;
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
