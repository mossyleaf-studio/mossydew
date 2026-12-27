<?php

declare(strict_types=1);

namespace App\Application\Planning\DeleteTask;

use App\Application\AtomicChange;
use App\Application\Identity\CurrentUser;
use App\Application\Transaction;
use App\Domain\Gamification\PlayerRepository;
use App\Domain\Planning\TaskRepository;
use Symfony\Component\Uid\Ulid;

final readonly class DeleteTaskHandler
{
    public function __construct(
        private TaskRepository $tasks,
        private Transaction $transaction,
        private AtomicChange $atomicChange,
        private PlayerRepository $players,
        private CurrentUser $currentUser,
    ) {
    }

    public function __invoke(Ulid $id): void
    {
        $user = $this->currentUser->get();

        $this->atomicChange->apply(function () use ($id, $user): void {
            $this->players->lockedOf($user);
            $this->tasks->remove($this->tasks->get($id));
            $this->transaction->commit();
        });
    }
}
