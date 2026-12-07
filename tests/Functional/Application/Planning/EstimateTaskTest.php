<?php

declare(strict_types=1);

namespace App\Tests\Functional\Application\Planning;

use App\Application\Planning\EstimateTask\EstimateTask;
use App\Application\Planning\EstimateTask\EstimateTaskHandler;
use App\Application\Planning\TaskView;
use App\Domain\Planning\Exception\UnknownEstimate;
use App\Domain\Planning\PlanShortcut;
use App\Tests\Support\ActsAsUser;
use App\Tests\Support\FreezesClock;
use App\Tests\Support\PlansTasks;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Uid\Ulid;

final class EstimateTaskTest extends KernelTestCase
{
    use ActsAsUser;
    use FreezesClock;
    use PlansTasks;

    protected function setUp(): void
    {
        self::freezeAt('2026-10-06 08:00 UTC');
        self::actAsNewUser();
    }

    public function testSetChangeAndClearAnEstimate(): void
    {
        $task = self::createTask('Vet', PlanShortcut::Today);

        self::assertSame(60, $this->estimate($task, 60)->estimateMinutes);
        self::assertSame(240, $this->estimate($task, 240)->estimateMinutes);
        self::assertNull($this->estimate($task, null)->estimateMinutes);
    }

    public function testAnUnknownEstimateIsRefused(): void
    {
        $task = self::createTask('Vet', PlanShortcut::Today);

        $this->expectExceptionObject(new UnknownEstimate(45));

        $this->estimate($task, 45);
    }

    private function estimate(TaskView $task, ?int $minutes): TaskView
    {
        return self::getContainer()->get(EstimateTaskHandler::class)(new EstimateTask(Ulid::fromString($task->id), $minutes));
    }
}
