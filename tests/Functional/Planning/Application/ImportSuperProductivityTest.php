<?php

declare(strict_types=1);

namespace App\Tests\Functional\Planning\Application;

use App\Planning\Application\ImportSuperProductivity\ImportReport;
use App\Planning\Application\ImportSuperProductivity\ImportSuperProductivity;
use App\Planning\Application\ImportSuperProductivity\ImportSuperProductivityHandler;
use App\Planning\Application\ImportSuperProductivity\SuperProductivityBackup;
use App\Planning\Application\ListProjects\ListProjectsHandler;
use App\Planning\Application\ProjectView;
use App\Planning\Domain\Exception\ImportAlreadyRunning;
use App\Planning\Domain\ProjectRepository;
use App\Planning\Domain\Quadrant;
use App\Planning\Domain\Task;
use App\Planning\Domain\TaskRepository;
use App\Planning\Infrastructure\Persistence\Doctrine\DoctrineImportSlot;
use App\Shared\Domain\Day;
use App\Tests\Support\ActsAsUser;
use App\Tests\Support\FreezesClock;
use App\Tests\Support\OpensAnotherConnection;
use App\Tests\Support\PlansTasks;
use App\Tests\Support\SuperProductivityBackups;
use Doctrine\ORM\EntityManagerInterface;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

final class ImportSuperProductivityTest extends KernelTestCase
{
    use ActsAsUser;
    use FreezesClock;
    use OpensAnotherConnection;
    use PlansTasks;

    protected function setUp(): void
    {
        self::freezeAt('2026-10-06 08:00 UTC');
        self::actAsNewUser('Europe/Paris');
    }

    public function testASecondImportOfTheSameUserIsRefusedWhileOneRuns(): void
    {
        $user = self::actAsNewUser();
        $other = self::otherConnection();
        $other->beginTransaction();
        $other->executeQuery('SELECT pg_advisory_xact_lock(?, hashtext(?))', [DoctrineImportSlot::NAMESPACE, (string) $user->id()]);

        try {
            self::import();
            self::fail('The second import was accepted.');
        } catch (ImportAlreadyRunning) {
            self::assertSame([], self::imported());
        } finally {
            $other->rollBack();
        }
    }

    public function testImportsOpenTasksIntoProjectsAndQuadrants(): void
    {
        $music = self::createProject('musique');

        self::assertEquals(new ImportReport(6, 0, 1), self::import());

        $tasks = self::imported();
        self::assertSame(['sp:call', 'sp:loose', 'sp:mix', 'sp:mix-vocals', 'sp:tax', 'sp:vet'], array_keys($tasks));
        self::assertNull($tasks['sp:vet']->project());
        self::assertSame('2026-10-06', Day::format($tasks['sp:vet']->plannedOn()));
        self::assertSame('2026-10-05', $tasks['sp:vet']->createdAt()->format('Y-m-d'));
        self::assertSame($music->id, (string) $tasks['sp:mix']->project()?->id());
        self::assertSame([Quadrant::DoFirst, '2026-10-08', '2026-10-10', 'Bus compression'], [$tasks['sp:mix']->quadrant(), Day::format($tasks['sp:mix']->plannedOn()), Day::format($tasks['sp:mix']->dueOn()), $tasks['sp:mix']->notes()]);
        self::assertSame($tasks['sp:mix'], $tasks['sp:mix-vocals']->parent());
        self::assertSame($music->id, (string) $tasks['sp:mix-vocals']->project()?->id());
        self::assertSame('Travail', $tasks['sp:tax']->project()?->name());
        self::assertSame('2026-10-07', Day::format($tasks['sp:tax']->plannedOn()));
        self::assertSame([Quadrant::Schedule, Quadrant::Schedule], [$tasks['sp:call']->quadrant(), $tasks['sp:tax']->quadrant()]);
        self::assertLessThan($tasks['sp:tax']->rank(), $tasks['sp:call']->rank());
        self::assertNull($tasks['sp:loose']->quadrant());
        self::assertNull($tasks['sp:loose']->plannedOn());
    }

    public function testImportedProjectsGoLast(): void
    {
        self::createProject('Zoo');
        self::createProject('musique');

        self::import();

        self::assertSame(['Zoo', 'musique', 'Travail'], array_map(static fn (ProjectView $project): string => $project->name, self::getContainer()->get(ListProjectsHandler::class)()));
    }

    public function testImportingTheSameBackupAgainAddsNothing(): void
    {
        self::import();
        self::getContainer()->get(EntityManagerInterface::class)->clear();

        self::assertEquals(new ImportReport(0, 6, 0), self::import());
        self::assertCount(6, self::imported());
        self::assertCount(2, self::getContainer()->get(ProjectRepository::class)->all());
    }

    public function testControlCharactersNeverCutNorAbortAnImport(): void
    {
        $task = static fn (string $title, string $projectId): array => ['title' => $title, 'projectId' => $projectId, 'notes' => "one\0\n\ttwo"];
        $backup = [
            'task' => ['entities' => [
                'cut' => $task("a\0b", 'music'),
                'twin' => $task('c', 'music-bis'),
                'blank' => $task("\0\u{0085}", 'music'),
                'lost' => $task('d', 'nameless'),
            ]],
            'project' => ['entities' => [
                'music' => ['title' => "Mu\0sic"],
                'music-bis' => ['title' => "Music\u{0001}"],
                'nameless' => ['title' => "\0 "],
            ]],
        ];

        $report = self::getContainer()->get(ImportSuperProductivityHandler::class)(new ImportSuperProductivity(static fn (): SuperProductivityBackup => SuperProductivityBackup::read($backup)));
        self::getContainer()->get(EntityManagerInterface::class)->clear();

        self::assertEquals(new ImportReport(3, 0, 1), $report);
        $tasks = self::imported();
        self::assertSame(['sp:cut', 'sp:lost', 'sp:twin'], array_keys($tasks));
        self::assertSame(['ab', "one\n\ttwo", 'Music'], [$tasks['sp:cut']->title(), $tasks['sp:cut']->notes(), $tasks['sp:cut']->project()?->name()]);
        self::assertSame('Music', $tasks['sp:twin']->project()?->name());
        self::assertNull($tasks['sp:lost']->project());
    }

    /**
     * @return iterable<string, array{string, string}>
     */
    public static function namesEqualOnceCut(): iterable
    {
        $short = str_repeat('x', 59);
        yield 'longer first' => [$short.' b', $short];
        yield 'shorter first' => [$short, $short.' b'];
        yield 'other case' => [$short.' b', mb_strtoupper($short)];
    }

    #[DataProvider('namesEqualOnceCut')]
    public function testNamesThatBecomeEqualOnceCutShareOneProject(string $first, string $second): void
    {
        $report = self::importProjects($first, $second);

        self::assertEquals(new ImportReport(2, 0, 1), $report);
        $tasks = self::imported();
        self::assertSame(str_repeat('x', 59), mb_strtolower((string) $tasks['sp:a']->project()?->name()));
        self::assertSame($tasks['sp:a']->project(), $tasks['sp:b']->project());
    }

    public function testACutNameReusesMyProject(): void
    {
        $mine = self::createProject(str_repeat('X', 59));

        self::assertEquals(new ImportReport(2, 0, 0), self::importProjects(str_repeat('x', 59).' b', str_repeat('x', 59).' c'));
        self::assertSame($mine->id, (string) self::imported()['sp:a']->project()?->id());
    }

    public function testNamesThatStillDifferOnceCutStaySeparate(): void
    {
        self::assertEquals(new ImportReport(2, 0, 2), self::importProjects(str_repeat('x', 58).' b more', str_repeat('x', 58).' c more'));
    }

    private static function importProjects(string $first, string $second): ImportReport
    {
        $backup = SuperProductivityBackup::read([
            'task' => ['entities' => ['a' => ['title' => 'a', 'projectId' => 'one'], 'b' => ['title' => 'b', 'projectId' => 'two']]],
            'project' => ['entities' => ['one' => ['title' => $first], 'two' => ['title' => $second]]],
        ]);
        $report = self::getContainer()->get(ImportSuperProductivityHandler::class)(new ImportSuperProductivity(static fn (): SuperProductivityBackup => $backup));
        self::getContainer()->get(EntityManagerInterface::class)->clear();

        return $report;
    }

    private static function import(): ImportReport
    {
        return self::getContainer()->get(ImportSuperProductivityHandler::class)(new ImportSuperProductivity(static fn (): SuperProductivityBackup => SuperProductivityBackup::read(SuperProductivityBackups::sample())));
    }

    /**
     * @return array<string, Task>
     */
    private static function imported(): array
    {
        $tasks = self::getContainer()->get(TaskRepository::class)->linked('sp:');
        ksort($tasks);

        return $tasks;
    }
}
