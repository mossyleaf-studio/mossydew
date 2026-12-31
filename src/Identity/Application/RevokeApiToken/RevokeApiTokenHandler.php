<?php

declare(strict_types=1);

namespace App\Identity\Application\RevokeApiToken;

use App\Identity\Domain\ApiTokenRepository;
use App\Shared\Application\Transaction;
use Symfony\Component\Uid\Ulid;

final readonly class RevokeApiTokenHandler
{
    public function __construct(
        private ApiTokenRepository $tokens,
        private Transaction $transaction,
    ) {
    }

    public function __invoke(Ulid $id): void
    {
        $this->tokens->remove($this->tokens->get($id));
        $this->transaction->commit();
    }
}
