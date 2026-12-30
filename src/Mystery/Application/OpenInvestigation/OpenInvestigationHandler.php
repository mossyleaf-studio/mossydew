<?php

declare(strict_types=1);

namespace App\Mystery\Application\OpenInvestigation;

use App\Identity\Application\CurrentUser;
use App\Mystery\Application\ShowInvestigation\InvestigationView;
use App\Mystery\Domain\CaseSource;
use App\Mystery\Domain\Exception\CaseStillOpen;
use App\Mystery\Domain\Investigation;
use App\Mystery\Domain\InvestigationRepository;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;
use Psr\Clock\ClockInterface;

final readonly class OpenInvestigationHandler
{
    public function __construct(
        private CurrentUser $currentUser,
        private InvestigationRepository $investigations,
        private CaseSource $cases,
        private AtomicChange $atomicChange,
        private Transaction $transaction,
        private ClockInterface $clock,
    ) {
    }

    public function __invoke(): InvestigationView
    {
        $user = $this->currentUser->get();
        $investigation = $this->atomicChange->apply(function () use ($user): Investigation {
            if (null !== $this->investigations->openLockedOf($user)) {
                throw new CaseStillOpen();
            }
            $investigation = Investigation::open($user, $this->cases->generate(), $this->clock->now(), gift: !$this->investigations->receivedGift($user));
            $this->investigations->add($investigation);
            $this->transaction->commit();

            return $investigation;
        });

        return InvestigationView::of($investigation, $this->investigations->solvedCount($user));
    }
}
