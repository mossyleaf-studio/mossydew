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
use App\Application\Planning\Injust\InjustJournal;
use App\Application\Planning\TaskView;
use App\Application\Planning\Today;
use App\Application\Social\AdvanceGoals;
use App\Application\Transaction;
use App\Domain\Gamification\Greenhouse\DewGain;
use App\Domain\Gamification\Herbarium\Species;
use App\Domain\Gamification\PlayerRepository;
use App\Domain\Gamification\Reward;
use App\Domain\Gamification\RewardPolicy;
use App\Domain\Planning\Injust\InjustEventType;
use App\Domain\Planning\Task;
use App\Domain\Planning\TaskRepository;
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
        private InjustJournal $injust,
        private AdvanceGoals $advanceGoals,
        private RevealClues $revealClues,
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
                $leveledUpTo = null;
                $newSpecies = [];
                $rewarded = [];
                foreach ($completed as $done) {
                    ($this->continueSeries)($done);
                    $this->injust->record($done, InjustEventType::Done);
                    if (!$done->claimReward($this->today->now())) {
                        continue;
                    }
                    $rewarded[] = $done;
                    $player->recordActivity($today);
                    $earned = $this->policy->rewardFor($done, $today, $player->streak()->current);
                    $done->creditXp($earned->xp);
                    $reward = null === $reward ? $earned : $reward->plus($earned);
                }
                if (null !== $reward) {
                    $levelBefore = $player->highestLevel();
                    $leveledUpTo = $player->earn($reward);
                    if (null !== $leveledUpTo) {
                        $newSpecies = ($this->collectSpecies)($player->owner(), $leveledUpTo - $levelBefore);
                    }
                }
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
