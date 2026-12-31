<?php

declare(strict_types=1);

namespace App\Planning\Application\DeleteTask;

use App\Identity\Application\CurrentUser;
use App\Planning\Application\OwnerLock;
use App\Planning\Domain\TaskRepository;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;
use Symfony\Component\Uid\Ulid;

final readonly class DeleteTaskHandler
{
    public function __construct(
        private TaskRepository $tasks,
        private Transaction $transaction,
        private AtomicChange $atomicChange,
        private OwnerLock $lock,
        private CurrentUser $currentUser,
    ) {
    }

    public function __invoke(Ulid $id): void
    {
        $user = $this->currentUser->get();

        $this->atomicChange->apply(function () use ($id, $user): void {
            $this->lock->take($user);
            $this->tasks->remove($this->tasks->get($id));
            $this->transaction->commit();
        });
    }
}
