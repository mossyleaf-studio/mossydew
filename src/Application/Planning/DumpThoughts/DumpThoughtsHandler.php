<?php

declare(strict_types=1);

namespace App\Application\Planning\DumpThoughts;

use App\Application\Identity\CurrentUser;
use App\Application\Planning\TaskView;
use App\Application\Planning\Today;
use App\Application\Transaction;
use App\Domain\Planning\BrainDump;
use App\Domain\Planning\Task;
use App\Domain\Planning\TaskRepository;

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
