<?php

declare(strict_types=1);

namespace App\Tests\Functional\Application\Planning;

use App\Application\Planning\DumpThoughts\DumpThoughts;
use App\Application\Planning\DumpThoughts\DumpThoughtsHandler;
use App\Application\Planning\ListInboxTasks\ListInboxTasksHandler;
use App\Domain\Planning\Exception\EmptyBrainDump;
use App\Tests\Support\ActsAsUser;
use App\Tests\Support\FreezesClock;
use App\Tests\Support\PlansTasks;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

final class DumpThoughtsHandlerTest extends KernelTestCase
{
    use ActsAsUser;
    use FreezesClock;
    use PlansTasks;

    protected function setUp(): void
    {
        self::freezeAt('2026-10-06 08:00 UTC');
        self::actAsNewUser();
    }

    public function testEveryLineBecomesAnInboxTaskInLineOrder(): void
    {
        $tasks = self::getContainer()->get(DumpThoughtsHandler::class)(new DumpThoughts("  Call the vet \r\n\nBuy stamps\rReply   to Sam\n"));

        self::assertSame(['Call the vet', 'Buy stamps', 'Reply to Sam'], self::titles($tasks));
        foreach ($tasks as $task) {
            self::assertSame([null, null, null, null, null, false], [$task->projectId, $task->plannedOn, $task->dueOn, $task->quadrant, $task->notes, $task->done]);
        }
        self::assertSame(['Call the vet', 'Buy stamps', 'Reply to Sam'], self::titles(self::getContainer()->get(ListInboxTasksHandler::class)()));
    }

    public function testALongLineKeepsItsWholeTextInTheNotes(): void
    {
        $long = trim(str_repeat('Lorem ipsum ', 20));

        $tasks = self::getContainer()->get(DumpThoughtsHandler::class)(new DumpThoughts("$long\nShort"));

        self::assertSame(200, mb_strlen($tasks[0]->title));
        self::assertSame($long, $tasks[0]->notes);
        self::assertNull($tasks[1]->notes);
    }

    public function testABlankDumpCreatesNothing(): void
    {
        $this->expectExceptionObject(new EmptyBrainDump());

        self::getContainer()->get(DumpThoughtsHandler::class)(new DumpThoughts(" \n\t "));
    }
}
