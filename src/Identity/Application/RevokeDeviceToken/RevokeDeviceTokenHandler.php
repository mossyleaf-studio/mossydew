<?php

declare(strict_types=1);

namespace App\Identity\Application\RevokeDeviceToken;

use App\Identity\Application\CurrentUser;
use App\Identity\Domain\DeviceTokenRepository;
use App\Shared\Application\Transaction;

final readonly class RevokeDeviceTokenHandler
{
    public function __construct(
        private DeviceTokenRepository $tokens,
        private CurrentUser $currentUser,
        private Transaction $transaction,
    ) {
    }

    public function __invoke(RevokeDeviceToken $command): void
    {
        $token = $this->tokens->withSecret($command->secret);
        if (null !== $token && $token->owner()->id()->equals($this->currentUser->get()->id())) {
            $this->tokens->remove($token);
            $this->transaction->commit();
        }
    }
}
