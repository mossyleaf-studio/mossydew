<?php

declare(strict_types=1);

namespace App\Tests\Support;

use App\Domain\Gamification\Achievement\Rule\CommonGround;
use App\Domain\Gamification\Achievement\UnlockedAchievement;
use App\Domain\Gamification\Herbarium\SpeciesCatalog;
use App\Domain\Gamification\Herbarium\Specimen;
use App\Domain\Identity\ApiToken;
use App\Domain\Mystery\Investigation;
use App\Domain\Planning\Project;
use App\Domain\Planning\ProjectColor;
use App\Domain\Planning\Quadrant;
use App\Domain\Planning\Task;
use App\Domain\Social\Friendship;
use App\Domain\Social\SharedGoal;
use Doctrine\ORM\EntityManagerInterface;

trait ArrangesFirstOwner
{
    use ActsAsUser;

    protected static function arrangeFirstOwner(): FirstOwner
    {
        $entityManager = self::getContainer()->get(EntityManagerInterface::class);
        $now = new \DateTimeImmutable();
        $yesterday = $now->modify('-1 day');
        $user = self::createUser();
        $friend = self::createUser();

        $project = Project::create($user, 'Secret project', ProjectColor::Moss, $now, 0);
        $task = Task::create($user, 'Secret task', $now);
        $task->classify(Quadrant::DoFirst, 0);
        $task->planFor($yesterday);
        $task->dueBy($yesterday);
        $task->linkTo('secret:1');
        $task->addSubtask('Secret subtask', $now);
        $upcoming = Task::create($user, 'Secret upcoming', $now);
        $upcoming->planFor($now->modify('+3 days'));
        $filed = Task::create($user, 'Secret filed', $now);
        $filed->fileUnder($project);
        $done = Task::create($user, 'Secret done', $now);
        $done->classify(Quadrant::Schedule, 0);
        $done->complete($now);
        $done->claimReward($now);
        $deleted = Task::create($user, 'Secret deleted', $now);

        $reached = SharedGoal::set($user, 'Secret reached', 1, $now->modify('+9 days'), [$friend], $now);
        $reached->contribute($user, 1, $now, $now);
        $goal = SharedGoal::set($user, 'Secret goal', 5, $now->modify('+9 days'), [$friend], $now);

        $case = (new ReadyMadeCase())->generate();
        $solved = Investigation::open($user, $case, $now);
        $solved->accuse($case->solution, (int) $case->floorplan->murdererIn($case->solution, $case->victim), $now);
        $gift = Investigation::open($user, $case, $now, true);

        $apiToken = ApiToken::issue($user, 'Secret app', 'secret', $now);

        array_map($entityManager->persist(...), [
            $project, $task, $upcoming, $filed, $done, $deleted, $reached, $goal, $solved, $gift, $apiToken,
            Friendship::between($user, $friend, $now),
            Specimen::collect($user, SpeciesCatalog::all()[0], $now),
            UnlockedAchievement::unlock($user, new CommonGround(), $now),
        ]);
        $entityManager->flush();
        $entityManager->remove($deleted);
        $entityManager->flush();
        $entityManager->getConnection()->executeStatement('UPDATE greenhouse SET dew_gathered = 3 WHERE owner_id = ?', [$user->id()->toRfc4122()]);

        return new FirstOwner($user, $friend, $project->id(), $task->id(), $goal->id(), $apiToken->id());
    }
}
