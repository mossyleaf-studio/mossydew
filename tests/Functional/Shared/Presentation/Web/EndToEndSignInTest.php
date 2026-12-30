<?php

declare(strict_types=1);

namespace App\Tests\Functional\Shared\Presentation\Web;

use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use App\Kernel;
use App\Tests\Support\ActsAsUser;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\HttpFoundation\Request;

final class EndToEndSignInTest extends WebTestCase
{
    use ActsAsUser;

    public function testANewAccountSignsInWithoutTheMossyleafRedirects(): void
    {
        $client = self::createClient();

        $client->jsonRequest('POST', '/login/e2e', ['account' => 'account-1', 'email' => 'fern@example.com', 'name' => 'Fern']);

        self::assertResponseStatusCodeSame(204);
        self::assertNotNull($client->getCookieJar()->get('REMEMBERME'));
        $client->jsonRequest('GET', '/api/player');
        self::assertResponseIsSuccessful();
        self::assertSame('Fern', self::getContainer()->get(UserRepository::class)->findByAccountId('account-1')?->displayName());
    }

    public function testAnExistingAccountSignsInAgain(): void
    {
        $client = self::createClient();
        $user = self::createUser();
        $users = self::getContainer()->get(EntityManagerInterface::class)->getRepository(User::class);
        $before = $users->count();

        $client->jsonRequest('POST', '/login/e2e', ['account' => (string) $user->accountId()]);

        self::assertResponseStatusCodeSame(204);
        $client->jsonRequest('GET', '/api/player');
        self::assertResponseIsSuccessful();
        self::assertSame($before, $users->count());
        self::assertSame((string) $user->id(), (string) self::getContainer()->get(UserRepository::class)->findByAccountId((string) $user->accountId())?->id());
    }

    public function testAnAccountIsRequired(): void
    {
        $client = self::createClient();

        $client->jsonRequest('POST', '/login/e2e', []);

        self::assertResponseStatusCodeSame(400);
    }

    public function testTheRouteIsAbsentFromProduction(): void
    {
        $kernel = new Kernel('prod', true);

        $response = $kernel->handle(Request::create('/login/e2e', 'POST'));
        $kernel->shutdown();

        self::assertSame(404, $response->getStatusCode());
    }
}
