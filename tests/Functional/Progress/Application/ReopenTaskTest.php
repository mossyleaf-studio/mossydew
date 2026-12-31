<?php

declare(strict_types=1);

namespace App\Tests\Functional\Progress\Application;

use App\Identity\Domain\User;
use App\Progress\Application\ReopenTask\ReopenTaskHandler;
use App\Social\Domain\SharedGoal;
use App\Social\Domain\SharedGoalRepository;
use App\Tests\Support\ActsAsUser;
use App\Tests\Support\FreezesClock;
use App\Tests\Support\PlansTasks;
use App\Tests\Support\RecordsStatements;
use Doctrine\DBAL\Connection;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Clock\Clock;
use Symfony\Component\Uid\Ulid;

final class ReopenTaskTest extends KernelTestCase
{
    use ActsAsUser;
    use FreezesClock;
    use PlansTasks;
    use RecordsStatements;

    private User $user;

    protected function setUp(): void
    {
        self::freezeAt('2026-10-06 08:00 UTC');
        $this->user = self::actAsNewUser();
        self::getContainer()->get(SharedGoalRepository::class)->add(SharedGoal::set($this->user, 'Together', 9, new \DateTimeImmutable('2026-10-31'), [self::createUser()], Clock::get()->now()));
        self::getContainer()->get(EntityManagerInterface::class)->flush();
    }

    public function testReopeningWithdrawsTheTaskAndTheParentItReopensFromTheOpenGoals(): void
    {
        self::completeTask(self::createTask('Vet'));
        $subtask = self::addSubtask(self::createTask('Fox drawing'), 'Sketch');
        self::completeTask($subtask);
        self::assertSame(3, $this->contributed());

        self::getContainer()->get(ReopenTaskHandler::class)(Ulid::fromString($subtask->id));

        self::assertSame(1, $this->contributed());
    }

    public function testReopeningATaskWithoutAKeptRewardLocksNeitherGoalsNorGreenhouse(): void
    {
        $task = self::createTask('Vet');
        self::completeTask($task);
        self::getContainer()->get(Connection::class)->executeStatement('UPDATE task SET reward_xp = NULL, reward_dew = NULL');
        self::getContainer()->get(EntityManagerInterface::class)->clear();

        $statements = $this->statements(static fn () => self::getContainer()->get(ReopenTaskHandler::class)(Ulid::fromString($task->id)));

        self::assertSame([], preg_grep('/FROM (shared_goal|greenhouse)\b/', $statements));
        self::assertSame(1, $this->contributed());
    }

    private function contributed(): int
    {
        $total = self::getContainer()->get(Connection::class)->fetchOne('SELECT SUM(contributed) FROM goal_member WHERE user_id = ?', [$this->user->id()->toRfc4122()]);
        self::assertIsNumeric($total);

        return (int) $total;
    }
}
