<?php

declare(strict_types=1);

namespace App\Tests\Functional\Application\Planning;

use App\Application\Planning\ShowTask\ShowTaskHandler;
use App\Domain\Shared\Exception\NotFound;
use App\Tests\Support\ActsAsUser;
use App\Tests\Support\FreezesClock;
use App\Tests\Support\PlansTasks;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Uid\Ulid;

final class ShowTaskTest extends KernelTestCase
{
    use ActsAsUser;
    use FreezesClock;
    use PlansTasks;

    protected function setUp(): void
    {
        self::freezeAt('2026-10-06 08:00 UTC');
        self::actAsNewUser();
    }

    public function testShowsTheTaskWithItsSubtaskProgress(): void
    {
        $project = self::createProject('Drawings');
        $drawing = self::createTask('Fox drawing', projectId: $project->id);
        self::addSubtask($drawing, 'Sketch');

        $shown = self::getContainer()->get(ShowTaskHandler::class)(Ulid::fromString($drawing->id));

        self::assertSame([$drawing->id, 'Fox drawing', $project->id, 1, 0, false], [$shown->id, $shown->title, $shown->projectId, $shown->subtaskCount, $shown->subtasksDone, $shown->done]);
    }

    public function testAnotherUsersTaskIsNotFound(): void
    {
        $task = self::createTask('Secret');
        self::actAsNewUser();

        $this->expectException(NotFound::class);

        self::getContainer()->get(ShowTaskHandler::class)(Ulid::fromString($task->id));
    }
}
