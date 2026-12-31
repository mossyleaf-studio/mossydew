<?php

declare(strict_types=1);

namespace App\Identity\Application\CreateApiToken;

use App\Identity\Application\ApiTokenView;
use App\Identity\Application\CurrentUser;
use App\Identity\Domain\ApiToken;
use App\Identity\Domain\ApiTokenRepository;
use App\Identity\Domain\Exception\DuplicateApiTokenName;
use App\Shared\Application\Transaction;
use Psr\Clock\ClockInterface;
use Random\Randomizer;

final readonly class CreateApiTokenHandler
{
    public function __construct(
        private ApiTokenRepository $tokens,
        private CurrentUser $currentUser,
        private Randomizer $randomizer,
        private ClockInterface $clock,
        private Transaction $transaction,
    ) {
    }

    public function __invoke(string $name): CreatedApiToken
    {
        $secret = ApiToken::PREFIX.bin2hex($this->randomizer->getBytes(24));
        $token = ApiToken::issue($this->currentUser->get(), $name, $secret, $this->clock->now());
        foreach ($this->tokens->all() as $existing) {
            if ($existing->externalIdPrefix() === $token->externalIdPrefix()) {
                throw new DuplicateApiTokenName($token->name());
            }
        }
        $this->tokens->add($token);
        $this->transaction->commit();

        return new CreatedApiToken(ApiTokenView::of($token), $secret);
    }
}
