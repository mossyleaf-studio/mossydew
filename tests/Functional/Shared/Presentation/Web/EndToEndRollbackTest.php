<?php

declare(strict_types=1);

namespace App\Tests\Functional\Shared\Presentation\Web;

use App\Identity\Domain\UserRepository;
use App\Kernel;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\HttpFoundation\Request;

final class EndToEndRollbackTest extends WebTestCase
{
    public function testWhatWasWrittenSinceTheStartingStateIsGone(): void
    {
        $client = self::createClient();
        $client->jsonRequest('POST', '/login/e2e', ['account' => 'account-1', 'email' => 'fern@example.com', 'name' => 'Fern']);
        self::assertResponseStatusCodeSame(204);
        self::assertNotNull(self::getContainer()->get(UserRepository::class)->findByAccountId('account-1'));

        $client->jsonRequest('POST', '/login/e2e/rollback');

        self::assertResponseStatusCodeSame(204);
        self::assertNull(self::getContainer()->get(UserRepository::class)->findByAccountId('account-1'));
    }

    public function testTheRouteIsAbsentFromProduction(): void
    {
        self::assertSame(404, $this->statusIn('prod'));
    }

    public function testTheRouteIsAbsentFromDevelopment(): void
    {
        self::assertSame(404, $this->statusIn('dev'));
    }

    private function statusIn(string $environment): int
    {
        $kernel = new Kernel($environment, true);
        $status = $kernel->handle(Request::create('/login/e2e/rollback', 'POST'))->getStatusCode();
        $kernel->shutdown();

        return $status;
    }
}
