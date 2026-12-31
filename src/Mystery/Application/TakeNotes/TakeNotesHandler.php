<?php

declare(strict_types=1);

namespace App\Mystery\Application\TakeNotes;

use App\Identity\Application\CurrentUser;
use App\Mystery\Domain\InvestigationRepository;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;
use App\Shared\Domain\Exception\NotFound;

final readonly class TakeNotesHandler
{
    public function __construct(
        private CurrentUser $currentUser,
        private InvestigationRepository $investigations,
        private AtomicChange $atomicChange,
        private Transaction $transaction,
    ) {
    }

    public function __invoke(TakeNotes $notes): void
    {
        $user = $this->currentUser->get();
        $this->atomicChange->apply(function () use ($user, $notes): void {
            $investigation = $this->investigations->openLockedOf($user);
            if (null === $investigation || !$investigation->id()->equals($notes->id)) {
                throw new NotFound('investigation', (string) $notes->id);
            }
            $investigation->takeNotes($notes->placements, $notes->crosses);
            $this->transaction->commit();
        });
    }
}
