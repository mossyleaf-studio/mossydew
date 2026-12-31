<?php

declare(strict_types=1);

namespace App\Tests\Unit\Planning\Application;

use App\Planning\Application\ImportSuperProductivity\SuperProductivityBackup;
use App\Planning\Application\ImportSuperProductivity\SuperProductivityTask;
use App\Planning\Domain\Exception\TooManyImportedTasks;
use App\Planning\Domain\Exception\UnreadableBackup;
use App\Tests\Support\SuperProductivityBackups;
use PHPUnit\Framework\TestCase;

final class SuperProductivityBackupTest extends TestCase
{
    public function testReadsOpenTasksWithTheirProjectAndMatrixTags(): void
    {
        $tasks = self::byId(SuperProductivityBackup::read(SuperProductivityBackups::sample()));

        self::assertSame(['vet', 'mix', 'mix-vocals', 'tax', 'loose', 'call'], array_keys($tasks));
        self::assertNull($tasks['vet']->projectName);
        self::assertTrue($tasks['vet']->plannedToday);
        self::assertSame(['Musique', true, true, '2026-10-08', '2026-10-10', 'Bus compression'], [$tasks['mix']->projectName, $tasks['mix']->urgent, $tasks['mix']->important, $tasks['mix']->plannedDay, $tasks['mix']->deadlineDay, $tasks['mix']->notes]);
        self::assertSame(['Musique', 'mix'], [$tasks['mix-vocals']->projectName, $tasks['mix-vocals']->parentId]);
        self::assertSame([false, true, 1], [$tasks['tax']->urgent, $tasks['tax']->important, $tasks['tax']->order]);
        self::assertSame(0, $tasks['call']->order);
        self::assertNull($tasks['loose']->plannedDay);
    }

    public function testReadsOlderBackupsWrappedInData(): void
    {
        self::assertCount(6, SuperProductivityBackup::read(['data' => SuperProductivityBackups::sample()])->tasks);
    }

    public function testRefusesAFileWithoutTasks(): void
    {
        $this->expectException(UnreadableBackup::class);

        SuperProductivityBackup::read(['project' => []]);
    }

    public function testRefusesMoreOpenTasksThanTheLimit(): void
    {
        try {
            SuperProductivityBackup::read(SuperProductivityBackups::large(5001));
            self::fail('The backup was accepted.');
        } catch (TooManyImportedTasks $refused) {
            self::assertSame(['limit' => 5000], $refused->parameters());
        }
    }

    public function testABlankTextCountsAsMissing(): void
    {
        $tasks = self::byId(SuperProductivityBackup::read([
            'project' => ['entities' => ['p' => ['title' => 'Home'], 'blank' => ['title' => "\u{00A0}"]]],
            'task' => ['entities' => [
                'empty' => ['title' => "\u{2028}", 'projectId' => 'p'],
                'child' => ['title' => 'child', 'parentId' => 'empty'],
                'lost' => ['title' => 'lost', 'projectId' => 'blank', 'notes' => "\u{00A0}\n"],
                'kept' => ['title' => 'kept', 'notes' => "\u{00A0}note"],
            ]],
        ]));

        self::assertSame(['child', 'lost', 'kept'], array_keys($tasks));
        self::assertSame('Home', $tasks['child']->projectName);
        self::assertNull($tasks['lost']->projectName);
        self::assertNull($tasks['lost']->notes);
        self::assertSame("\u{00A0}note", $tasks['kept']->notes);
    }

    /**
     * @return array<string, SuperProductivityTask>
     */
    private static function byId(SuperProductivityBackup $backup): array
    {
        return array_column(array_map(static fn (SuperProductivityTask $task): array => ['id' => $task->id, 'task' => $task], $backup->tasks), 'task', 'id');
    }
}
