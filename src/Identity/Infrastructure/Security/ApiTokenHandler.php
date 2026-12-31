<?php

declare(strict_types=1);

namespace App\Identity\Infrastructure\Security;

use App\Identity\Domain\ApiTokenRepository;
use App\Shared\Application\Transaction;
use Psr\Clock\ClockInterface;
use Symfony\Component\HttpFoundation\RequestStack;
use Symfony\Component\Security\Core\Exception\BadCredentialsException;
use Symfony\Component\Security\Http\AccessToken\AccessTokenHandlerInterface;
use Symfony\Component\Security\Http\Authenticator\Passport\Badge\UserBadge;

final readonly class ApiTokenHandler implements AccessTokenHandlerInterface
{
    public function __construct(
        private ApiTokenRepository $tokens,
        private RequestStack $requests,
        private ClockInterface $clock,
        private Transaction $transaction,
    ) {
    }

    public function getUserBadgeFrom(#[\SensitiveParameter] string $accessToken): UserBadge
    {
        $token = $this->tokens->withSecret($accessToken) ?? throw new BadCredentialsException('Invalid access token.');
        $token->markUsed($this->clock->now());
        $this->transaction->commit();
        $this->requests->getMainRequest()?->attributes->set(RequestCallingApp::ATTRIBUTE, $token->externalIdPrefix());

        return new UserBadge((string) $token->owner()->id());
    }
}
