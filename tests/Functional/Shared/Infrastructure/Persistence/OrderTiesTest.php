<?php

declare(strict_types=1);

namespace App\Tests\Functional\Shared\Infrastructure\Persistence;

use App\Gamification\Domain\Achievement\Rule\CommonGround;
use App\Gamification\Domain\Achievement\Rule\FirstCase;
use App\Gamification\Domain\Achievement\UnlockedAchievement;
use App\Gamification\Infrastructure\Persistence\Doctrine\DoctrineUnlockedAchievementRepository;
use App\Mystery\Domain\Investigation;
use App\Mystery\Infrastructure\Persistence\Doctrine\DoctrineInvestigationRepository;
use App\Planning\Application\ShowMatrix\ShowMatrixHandler;
use App\Planning\Application\TaskView;
use App\Planning\Domain\Quadrant;
use App\Planning\Domain\Task;
use App\Planning\Infrastructure\Persistence\Doctrine\DoctrineTaskQueries;
use App\Planning\Infrastructure\Persistence\Doctrine\DoctrineTaskRepository;
use App\Social\Domain\Friendship;
use App\Social\Infrastructure\Persistence\Doctrine\DoctrineFriendshipRepository;
use App\Tests\Support\ActsAsUser;
use App\Tests\Support\ReadyMadeCase;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

final class OrderTiesTest extends KernelTestCase
{
    use ActsAsUser;

    public function testAchievementsUnlockedTogetherAreListedById(): void
    {
        $user = self::createUser();
        $now = new \DateTimeImmutable();
        $lower = UnlockedAchievement::unlock($user, new CommonGround(), $now);
        $higher = UnlockedAchievement::unlock($user, new FirstCase(), $now);
        $this->store($higher, $lower);

        $found = self::getContainer()->get(DoctrineUnlockedAchievementRepository::class)->of($user);

        self::assertSame([$lower, $higher], $found);
    }

    public function testFriendshipsOfTheSameMomentAreListedById(): void
    {
        $user = self::createUser();
        $now = new \DateTimeImmutable();
        $lower = Friendship::between($user, self::createUser(), $now);
        $higher = Friendship::between($user, self::createUser(), $now);
        $this->store($higher, $lower);

        $found = self::getContainer()->get(DoctrineFriendshipRepository::class)->of($user);

        self::assertSame([$lower, $higher], $found);
    }

    public function testAQuadrantOfTasksWithTheSameRankAndCreationIsReadById(): void
    {
        $user = self::createUser();
        self::actAs($user);
        $now = new \DateTimeImmutable();
        $lower = Task::create($user, 'Lower', $now);
        $higher = Task::create($user, 'Higher', $now);
        $lower->classify(Quadrant::DoFirst, 0);
        $higher->classify(Quadrant::DoFirst, 0);
        $this->store($higher, $lower);

        $found = self::getContainer()->get(DoctrineTaskRepository::class)->openInQuadrant(Quadrant::DoFirst);

        self::assertSame([$lower, $higher], $found);
    }

    public function testTasksWithTheSameDatesAndTitleAreListedById(): void
    {
        $user = self::createUser();
        self::actAs($user);
        $now = new \DateTimeImmutable();
        $lower = Task::create($user, 'Same', $now);
        $higher = Task::create($user, 'Same', $now);
        $this->store($higher, $lower);

        $found = self::getContainer()->get(ShowMatrixHandler::class)();

        self::assertSame([(string) $lower->id(), (string) $higher->id()], array_map(static fn (TaskView $task): string => $task->id, $found));
    }

    public function testTheLatestCompletedTaskOfASecondHasTheGreatestId(): void
    {
        $user = self::createUser();
        self::actAs($user);
        $now = new \DateTimeImmutable();
        $lower = Task::create($user, 'Lower', $now);
        $higher = Task::create($user, 'Higher', $now);
        $lower->complete($now);
        $higher->complete($now);
        $this->store($higher, $lower);

        $found = self::getContainer()->get(DoctrineTaskQueries::class)->lastCompletedBefore($now->modify('+1 minute'));

        self::assertSame($higher, $found);
    }

    public function testTheLatestSolvedInvestigationOfASecondHasTheGreatestId(): void
    {
        $user = self::createUser();
        $now = new \DateTimeImmutable();
        $case = (new ReadyMadeCase())->generate();
        $lower = Investigation::open($user, $case, $now);
        $higher = Investigation::open($user, $case, $now);
        foreach ([$lower, $higher] as $investigation) {
            $investigation->accuse($case->solution, (int) $case->floorplan->murdererIn($case->solution, $case->victim), $now);
        }
        $this->store($lower, $higher);

        $found = self::getContainer()->get(DoctrineInvestigationRepository::class)->latestOf($user);

        self::assertSame($higher, $found);
    }

    private function store(object ...$entities): void
    {
        $entityManager = self::getContainer()->get(EntityManagerInterface::class);
        array_map($entityManager->persist(...), $entities);
        $entityManager->flush();
    }
}
