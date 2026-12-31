<?php

declare(strict_types=1);

namespace App\Planning\Application\DumpThoughts;

use App\Identity\Application\CurrentUser;
use App\Identity\Application\Today;
use App\Planning\Application\TaskView;
use App\Planning\Domain\BrainDump;
use App\Planning\Domain\Task;
use App\Planning\Domain\TaskRepository;
use App\Shared\Application\Transaction;

final readonly class DumpThoughtsHandler
{
    public function __construct(
        private TaskRepository $tasks,
        private CurrentUser $currentUser,
        private Today $today,
        private Transaction $transaction,
    ) {
    }

    /**
     * @return list<TaskView>
     */
    public function __invoke(DumpThoughts $command): array
    {
        $lines = BrainDump::lines($command->text);
        $owner = $this->currentUser->get();
        $now = $this->today->now();
        $created = [];
        foreach ($lines as $line) {
            $task = Task::create($owner, $line, $now);
            $task->describe(mb_strlen($line) > Task::MAX_TITLE_LENGTH ? $line : null);
            $this->tasks->add($task);
            $created[] = $task;
        }
        $this->transaction->commit();

        return TaskView::list($created);
    }
}
