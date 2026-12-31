<?php

declare(strict_types=1);

namespace App\Tests\Functional\Shared\Infrastructure\Persistence;

use App\Gamification\Domain\Herbarium\SpeciesCatalog;
use App\Gamification\Infrastructure\Persistence\Doctrine\DoctrineGreenhouseRepository;
use App\Gamification\Infrastructure\Persistence\Doctrine\DoctrinePlayerRepository;
use App\Gamification\Infrastructure\Persistence\Doctrine\DoctrineSpecimenRepository;
use App\Gamification\Infrastructure\Persistence\Doctrine\DoctrineUnlockedAchievementRepository;
use App\Identity\Domain\User;
use App\Identity\Infrastructure\Persistence\Doctrine\DoctrineApiTokenRepository;
use App\Mystery\Infrastructure\Persistence\Doctrine\DoctrineInvestigationRepository;
use App\Planning\Domain\Project;
use App\Planning\Domain\Quadrant;
use App\Planning\Domain\Task;
use App\Planning\Infrastructure\Persistence\Doctrine\DoctrineProjectRepository;
use App\Planning\Infrastructure\Persistence\Doctrine\DoctrineTaskQueries;
use App\Planning\Infrastructure\Persistence\Doctrine\DoctrineTaskRepository;
use App\Planning\Infrastructure\Persistence\Doctrine\DoctrineTaskTombstoneRepository;
use App\Progress\Infrastructure\Persistence\Doctrine\DoctrinePlayerStatsLedger;
use App\Progress\Infrastructure\Persistence\Doctrine\DoctrineStatisticsQueries;
use App\Shared\Domain\Exception\NotFound;
use App\Shared\Infrastructure\Persistence\Doctrine\OwnerScope;
use App\Social\Infrastructure\Persistence\Doctrine\DoctrineFriendshipRepository;
use App\Social\Infrastructure\Persistence\Doctrine\DoctrineSharedGoalRepository;
use App\Tests\Support\ArrangesFirstOwner;
use App\Tests\Support\FirstOwner;
use Doctrine\ORM\EntityManagerInterface;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Finder\Finder;

final class OwnerFiltersTest extends KernelTestCase
{
    use ArrangesFirstOwner;

    private const array WITHOUT_ROW = [
        'DoctrineApiTokenRepository::withSecret' => 'looked up by secret before anybody is signed in',
        'DoctrineDeviceTokenRepository::withSecret' => 'looked up by secret before anybody is signed in',
        'DoctrineFriendInviteRepository::withSecret' => 'an invite link is meant for another user',
        'DoctrineFriendInviteRepository::lockedWithSecret' => 'an invite link is meant for another user',
        'DoctrineUserRepository::get' => 'a user is read by friends and sign-in',
        'DoctrineUserRepository::lockedGet' => 'locks the row of the signed-in user',
        'DoctrineUserRepository::findByEmail' => 'sign-in looks for the user',
        'DoctrineUserRepository::findByAccountId' => 'sign-in looks for the user',
        'DoctrineBatchSlot::claim' => 'takes a lock, reads no row',
        'DoctrineImportSlot::claim' => 'takes a lock, reads no row',
        'DoctrineAtomicChange::apply' => 'returns what the change returns, reads nothing',
        'OwnerScope::owner' => 'the signed-in user itself',
    ];

    /**
     * @param \Closure(User, FirstOwner): mixed $read
     */
    #[DataProvider('readers')]
    public function testAReaderShowsNothingOfAnotherUser(\Closure $read): void
    {
        $first = self::arrangeFirstOwner();
        $second = self::createUser();

        self::assertSame(0, $this->found($read, $second, $first), \sprintf('%s: another user finds the data of the first one', $this->dataName()));
        self::assertGreaterThan(0, $this->found($read, $first->user, $first), \sprintf('%s: its owner finds nothing, so the row proves nothing', $this->dataName()));
    }

    public function testEveryReaderHasARow(): void
    {
        $readers = self::publicReaders();
        $rows = array_keys(self::rows());
        $exempted = array_keys(self::WITHOUT_ROW);

        self::assertSame([], array_values(array_diff($readers, $rows, $exempted)), 'add a row to OwnerFiltersTest::readers() for these readers');
        self::assertSame([], array_values(array_diff([...$rows, ...$exempted], $readers)), 'these rows or exemptions name no reader: remove them');
        self::assertSame([], array_values(array_intersect($rows, $exempted)), 'these readers have both a row and an exemption: keep one');
    }

    /**
     * @return iterable<string, array{\Closure(User, FirstOwner): mixed}>
     */
    public static function readers(): iterable
    {
        foreach (self::rows() as $reader => $read) {
            yield $reader => [$read];
        }
    }

    /**
     * @return array<string, \Closure(User, FirstOwner): mixed>
     */
    private static function rows(): array
    {
        return [
            'DoctrineApiTokenRepository::get' => static fn (User $reader, FirstOwner $first): mixed => self::getContainer()->get(DoctrineApiTokenRepository::class)->get($first->apiToken),
            'DoctrineApiTokenRepository::all' => static fn (): mixed => self::getContainer()->get(DoctrineApiTokenRepository::class)->all(),
            'DoctrineFriendshipRepository::between' => static fn (User $reader, FirstOwner $first): mixed => self::getContainer()->get(DoctrineFriendshipRepository::class)->between($reader, $first->friend),
            'DoctrineFriendshipRepository::of' => static fn (User $reader): mixed => self::getContainer()->get(DoctrineFriendshipRepository::class)->of($reader),
            'DoctrineFriendshipRepository::with' => static fn (User $reader, FirstOwner $first): mixed => self::getContainer()->get(DoctrineFriendshipRepository::class)->with($reader, $first->friend->id()),
            'DoctrineGreenhouseRepository::of' => static fn (User $reader): mixed => self::getContainer()->get(DoctrineGreenhouseRepository::class)->of($reader)->dewGathered(),
            'DoctrineGreenhouseRepository::lockedOf' => static fn (User $reader): mixed => self::getContainer()->get(DoctrineGreenhouseRepository::class)->lockedOf($reader)->dewGathered(),
            'DoctrineInvestigationRepository::latestOf' => static fn (User $reader): mixed => self::getContainer()->get(DoctrineInvestigationRepository::class)->latestOf($reader),
            'DoctrineInvestigationRepository::openLockedOf' => static fn (User $reader): mixed => self::getContainer()->get(DoctrineInvestigationRepository::class)->openLockedOf($reader),
            'DoctrineInvestigationRepository::solvedCount' => static fn (User $reader): mixed => self::getContainer()->get(DoctrineInvestigationRepository::class)->solvedCount($reader),
            'DoctrineInvestigationRepository::receivedGift' => static fn (User $reader): mixed => self::getContainer()->get(DoctrineInvestigationRepository::class)->receivedGift($reader),
            'DoctrinePlayerRepository::of' => static fn (User $reader, FirstOwner $first): mixed => self::getContainer()->get(DoctrinePlayerRepository::class)->of($reader)->owner()->id()->equals($first->user->id()),
            'DoctrinePlayerRepository::lockedOf' => static fn (User $reader, FirstOwner $first): mixed => self::getContainer()->get(DoctrinePlayerRepository::class)->lockedOf($reader)->owner()->id()->equals($first->user->id()),
            'DoctrinePlayerStatsLedger::statsOf' => static function (User $reader): mixed {
                $stats = self::getContainer()->get(DoctrinePlayerStatsLedger::class)->statsOf(self::getContainer()->get(DoctrinePlayerRepository::class)->of($reader));

                return [$stats->tasksCompleted, $stats->doFirstCompleted, $stats->scheduleCompleted, $stats->tasksClassified, $stats->dewGathered, $stats->goalsReached, $stats->casesSolved];
            },
            'DoctrineProjectRepository::get' => static fn (User $reader, FirstOwner $first): mixed => self::getContainer()->get(DoctrineProjectRepository::class)->get($first->project),
            'DoctrineProjectRepository::named' => static fn (): mixed => self::getContainer()->get(DoctrineProjectRepository::class)->named('Secret project'),
            'DoctrineProjectRepository::all' => static fn (): mixed => self::getContainer()->get(DoctrineProjectRepository::class)->all(),
            'DoctrineProjectRepository::nextPosition' => static fn (): mixed => self::getContainer()->get(DoctrineProjectRepository::class)->nextPosition(),
            'DoctrineSharedGoalRepository::lockedGet' => static fn (User $reader, FirstOwner $first): mixed => self::getContainer()->get(DoctrineSharedGoalRepository::class)->lockedGet($reader, $first->goal),
            'DoctrineSharedGoalRepository::of' => static fn (User $reader): mixed => self::getContainer()->get(DoctrineSharedGoalRepository::class)->of($reader),
            'DoctrineSharedGoalRepository::lockedOpenOf' => static fn (User $reader): mixed => self::getContainer()->get(DoctrineSharedGoalRepository::class)->lockedOpenOf($reader),
            'DoctrineSpecimenRepository::of' => static fn (User $reader): mixed => self::getContainer()->get(DoctrineSpecimenRepository::class)->of($reader),
            'DoctrineSpecimenRepository::ofSpecies' => static fn (User $reader): mixed => self::getContainer()->get(DoctrineSpecimenRepository::class)->ofSpecies($reader, SpeciesCatalog::all()[0]),
            'DoctrineTaskRepository::get' => static fn (User $reader, FirstOwner $first): mixed => self::getContainer()->get(DoctrineTaskRepository::class)->get($first->task),
            'DoctrineTaskRepository::withExternalId' => static fn (): mixed => self::getContainer()->get(DoctrineTaskRepository::class)->withExternalId('secret:1'),
            'DoctrineTaskRepository::getAll' => static fn (User $reader, FirstOwner $first): mixed => self::getContainer()->get(DoctrineTaskRepository::class)->getAll([$first->task]),
            'DoctrineTaskRepository::openInQuadrant' => static fn (): mixed => self::getContainer()->get(DoctrineTaskRepository::class)->openInQuadrant(Quadrant::DoFirst),
            'DoctrineTaskRepository::nextRankIn' => static fn (): mixed => self::getContainer()->get(DoctrineTaskRepository::class)->nextRankIn(Quadrant::DoFirst),
            'DoctrineTaskRepository::openPlannedBefore' => static fn (): mixed => self::getContainer()->get(DoctrineTaskRepository::class)->openPlannedBefore(new \DateTimeImmutable('today')),
            'DoctrineTaskRepository::linked' => static fn (): mixed => self::getContainer()->get(DoctrineTaskRepository::class)->linked('secret:'),
            'DoctrineTaskTombstoneRepository::since' => static fn (): mixed => self::getContainer()->get(DoctrineTaskTombstoneRepository::class)->since(new \DateTimeImmutable('-1 day')),
            'DoctrineUnlockedAchievementRepository::of' => static fn (User $reader): mixed => self::getContainer()->get(DoctrineUnlockedAchievementRepository::class)->of($reader),
            'DoctrineTaskQueries::openForDay' => static fn (): mixed => self::getContainer()->get(DoctrineTaskQueries::class)->openForDay(new \DateTimeImmutable('today')),
            'DoctrineTaskQueries::completedBetween' => static fn (): mixed => self::getContainer()->get(DoctrineTaskQueries::class)->completedBetween(new \DateTimeImmutable('-1 day'), new \DateTimeImmutable('+1 day')),
            'DoctrineTaskQueries::lastCompletedBefore' => static fn (): mixed => self::getContainer()->get(DoctrineTaskQueries::class)->lastCompletedBefore(new \DateTimeImmutable('+1 day')),
            'DoctrineTaskQueries::openUpcomingBetween' => static fn (): mixed => self::getContainer()->get(DoctrineTaskQueries::class)->openUpcomingBetween(new \DateTimeImmutable('today'), new \DateTimeImmutable('+30 days')),
            'DoctrineTaskQueries::openWithoutProject' => static fn (): mixed => self::getContainer()->get(DoctrineTaskQueries::class)->openWithoutProject(),
            'DoctrineTaskQueries::ofProject' => static function (User $reader, FirstOwner $first): mixed {
                $project = self::getContainer()->get(EntityManagerInterface::class)->find(Project::class, $first->project) ?? self::fail('the project is gone');

                return self::getContainer()->get(DoctrineTaskQueries::class)->ofProject($project, new \DateTimeImmutable('-1 day'));
            },
            'DoctrineTaskQueries::open' => static fn (): mixed => self::getContainer()->get(DoctrineTaskQueries::class)->open(),
            'DoctrineTaskQueries::matching' => static fn (): mixed => self::getContainer()->get(DoctrineTaskQueries::class)->matching(null, null, null),
            'DoctrineTaskQueries::changedSince' => static fn (): mixed => self::getContainer()->get(DoctrineTaskQueries::class)->changedSince(null),
            'DoctrineTaskQueries::openCountByProject' => static fn (): mixed => self::getContainer()->get(DoctrineTaskQueries::class)->openCountByProject(),
            'DoctrineStatisticsQueries::countCompleted' => static fn (): mixed => self::getContainer()->get(DoctrineStatisticsQueries::class)->countCompleted(),
            'DoctrineStatisticsQueries::countOpen' => static fn (): mixed => self::getContainer()->get(DoctrineStatisticsQueries::class)->countOpen(),
            'DoctrineStatisticsQueries::countOverdue' => static fn (): mixed => self::getContainer()->get(DoctrineStatisticsQueries::class)->countOverdue(new \DateTimeImmutable('today')),
            'OwnerScope::restrict' => static fn (): mixed => self::getContainer()->get(OwnerScope::class)->restrict(self::getContainer()->get(EntityManagerInterface::class)->createQueryBuilder()->select('t')->from(Task::class, 't'), 't')->getQuery()->getResult(),
            'OwnerScope::findBy' => static fn (): mixed => self::getContainer()->get(OwnerScope::class)->findBy(Task::class),
            'OwnerScope::findOneBy' => static fn (User $reader, FirstOwner $first): mixed => self::getContainer()->get(OwnerScope::class)->findOneBy(Task::class, ['id' => $first->task]),
            'OwnerScope::get' => static fn (User $reader, FirstOwner $first): mixed => self::getContainer()->get(OwnerScope::class)->get(Task::class, $first->task, 'task'),
        ];
    }

    /**
     * @param \Closure(User, FirstOwner): mixed $read
     */
    private function found(\Closure $read, User $as, FirstOwner $first): int
    {
        $entityManager = self::getContainer()->get(EntityManagerInterface::class);
        $entityManager->clear();
        self::actAs($as);
        $entityManager->getConnection()->beginTransaction();
        try {
            $result = $read($entityManager->find(User::class, $as->id()) ?? self::fail('the reader is gone'), $first);
        } catch (NotFound) {
            return 0;
        } finally {
            $entityManager->getConnection()->rollBack();
        }

        return \count(array_filter(\is_array($result) ? $result : [$result]));
    }

    /**
     * @return list<string>
     */
    private static function publicReaders(): array
    {
        $root = \dirname(__DIR__, 5).'/src/';
        $files = (new Finder())->files()->in($root.'*/Infrastructure/Persistence/Doctrine')->sortByName();
        $readers = [];
        foreach ($files as $file) {
            if (1 !== preg_match('/\b(EntityManagerInterface|Connection|OwnerScope)\b/', (string) file_get_contents($file->getPathname()))) {
                continue;
            }
            $class = 'App\\'.str_replace('/', '\\', substr($file->getPathname(), \strlen($root), -4));
            self::assertTrue(class_exists($class));
            $reflection = new \ReflectionClass($class);
            foreach ($reflection->getMethods(\ReflectionMethod::IS_PUBLIC) as $method) {
                if (!$method->isConstructor() && !\in_array((string) $method->getReturnType(), ['void', 'never'], true)) {
                    $readers[] = $reflection->getShortName().'::'.$method->getName();
                }
            }
        }

        return $readers;
    }
}
