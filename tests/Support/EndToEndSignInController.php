<?php

declare(strict_types=1);

namespace App\Tests\Support;

use App\Identity\Application\SignIn\SignInHandler;
use App\Identity\Infrastructure\Security\SecurityUser;
use Mossyleaf\SignIn\Application\SignIn;
use Symfony\Bundle\SecurityBundle\Security;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Security\Http\Authenticator\Passport\Badge\RememberMeBadge;

final readonly class EndToEndSignInController
{
    public function __construct(private SignInHandler $signIn, private Security $security)
    {
    }

    public function __invoke(Request $request): Response
    {
        $payload = $request->getPayload();
        $account = $payload->getString('account');
        if ('' === $account) {
            return new Response(null, Response::HTTP_BAD_REQUEST);
        }

        $user = ($this->signIn)(new SignIn($account, $payload->has('email') ? $payload->getString('email') : null, $payload->getString('name')));
        $this->security->login(SecurityUser::fromUser($user), badges: [new RememberMeBadge()]);

        return new Response(null, Response::HTTP_NO_CONTENT);
    }
}
