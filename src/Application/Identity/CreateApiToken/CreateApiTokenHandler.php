<?php

declare(strict_types=1);

namespace App\Application\Identity\CreateApiToken;

use App\Application\Identity\ApiTokenView;
use App\Application\Identity\CurrentUser;
use App\Application\Transaction;
use App\Domain\Identity\ApiToken;
use App\Domain\Identity\ApiTokenRepository;
use App\Domain\Identity\Exception\DuplicateApiTokenName;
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
