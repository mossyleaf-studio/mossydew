<?php

declare(strict_types=1);

namespace App\Tests\Functional\Shared\Infrastructure\Monitoring;

use App\Shared\Domain\Exception\InvalidDay;
use App\Shared\Domain\Exception\NotFound;
use App\Tests\Support\DriverFailure;
use App\Tests\Support\FakeErrorTransport;
use App\Tests\Support\Json;
use App\Tests\Support\SignsInClient;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\RunInSeparateProcess;
use Sentry\Event;
use Sentry\Options;
use Sentry\SentrySdk;
use Sentry\Serializer\PayloadSerializer;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\BrowserKit\Cookie;
use Symfony\Component\Console\Input\ArgvInput;
use Symfony\Component\Console\Output\NullOutput;
use Symfony\Component\HttpKernel\Event\KernelEvent;
use Symfony\Component\HttpKernel\Exception\ServiceUnavailableHttpException;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Contracts\HttpClient\HttpClientInterface;

final class ExceptionReportingTest extends WebTestCase
{
    use SignsInClient;

    private const string DSN = 'https://public@tracker.test/1';

    protected function setUp(): void
    {
        self::setEnvironment('SENTRY_DSN', self::DSN);
        self::setEnvironment('SENTRY_RELEASE', 'v2026.12.27.1000');
    }

    protected function tearDown(): void
    {
        self::setEnvironment('SENTRY_DSN', '');
        self::setEnvironment('SENTRY_RELEASE', '');
        parent::tearDown();
    }

    public function testAnUnhandledExceptionIsSentOnceWithItsReleaseAndRoute(): void
    {
        $client = self::createClient();
        self::failOn(KernelEvents::CONTROLLER_ARGUMENTS, new \RuntimeException('boom'));

        $client->request('GET', '/login');

        self::assertResponseStatusCodeSame(500);
        $event = self::onlyEvent();
        self::assertSame('v2026.12.27.1000', $event->getRelease());
        self::assertSame('login', $event->getTags()['route']);
        self::assertSame('boom', $event->getExceptions()[0]->getValue());
    }

    public function testAFailureBeforeTheControllerStillNamesItsRoute(): void
    {
        $client = self::createClient();
        self::failOn(KernelEvents::REQUEST, new \RuntimeException('boom'), priority: 9);

        $client->request('GET', '/login');

        self::assertSame('login', self::onlyEvent()->getTags()['route']);
    }

    #[RunInSeparateProcess]
    public function testNothingOfTheRequestOrTheUserIsSent(): void
    {
        $secret = self::secret();
        $address = implode('.', [203, 0, 113, random_int(2, 250)]);
        $client = self::signedInClient($secret.'@example.com');
        self::failOn(KernelEvents::CONTROLLER_ARGUMENTS, new \RuntimeException('boom'));
        $client->getCookieJar()->set(new Cookie('remembered', $secret));

        $client->jsonRequest('POST', '/api/projects?code='.$secret, ['name' => $secret], ['HTTP_X_SECRET' => $secret, 'HTTP_USER_AGENT' => $secret, 'REMOTE_ADDR' => $address]);

        $event = self::onlyEvent();
        $payload = self::payload($event);
        self::assertStringNotContainsString($secret, $payload);
        self::assertStringNotContainsString($address, $payload);
        self::assertNull($event->getUser());
        self::assertSame(['method' => 'POST'], $event->getRequest());
    }

    /**
     * @return iterable<array{string, string}>
     */
    public static function invitationAddresses(): iterable
    {
        yield ['GET', '/friends/join/%s'];
        yield ['GET', '/api/friends/invites/%s'];
        yield ['POST', '/api/friends/invites/%s/accept'];
    }

    #[DataProvider('invitationAddresses')]
    public function testTheTokenOfAnInvitationIsNotSent(string $method, string $address): void
    {
        $token = bin2hex(random_bytes(24));
        $client = self::signedInClient();
        self::failOn(KernelEvents::CONTROLLER_ARGUMENTS, new \RuntimeException('boom'));

        $client->jsonRequest($method, \sprintf($address, $token));

        self::assertStringNotContainsString($token, self::payload(self::onlyEvent()));
    }

    public function testNoArgumentOfTheStackTraceIsSent(): void
    {
        $ignored = ini_set('zend.exception_ignore_args', '0');
        $secret = self::secret();
        $client = self::createClient();
        self::getContainer()->get('event_dispatcher')->addListener(KernelEvents::CONTROLLER_ARGUMENTS, static function (KernelEvent $event) use ($secret): void {
            if ($event->isMainRequest()) {
                self::failWith($secret);
            }
        });

        $client->request('GET', '/login');

        ini_set('zend.exception_ignore_args', (string) $ignored);
        $event = self::onlyEvent();
        self::assertNotNull($event->getExceptions()[0]->getStacktrace());
        self::assertStringNotContainsString($secret, self::payload($event));
    }

    /**
     * @return iterable<string, array{\Throwable, int}>
     */
    public static function answeredFailures(): iterable
    {
        yield 'domain exception' => [new InvalidDay('x'), 422];
        yield 'not found' => [new NotFound('task', 'x'), 404];
        yield 'saved twice' => [new UniqueConstraintViolationException(new DriverFailure('duplicate key', '23505'), null), 409];
    }

    #[DataProvider('answeredFailures')]
    public function testAnAnsweredFailureIsNotSent(\Throwable $exception, int $status): void
    {
        $client = self::createClient();
        self::failOn(KernelEvents::CONTROLLER_ARGUMENTS, $exception);

        $client->jsonRequest('GET', '/login');

        self::assertResponseStatusCodeSame($status);
        self::assertSame([], self::events());
    }

    /**
     * @return iterable<string, array{bool, string, string, int}>
     */
    public static function refusals(): iterable
    {
        yield 'no session' => [false, 'GET', '/api/tokens', 401];
        yield 'bad bearer token' => [false, 'GET', '/api/v1/projects', 401];
        yield 'unknown address' => [true, 'GET', '/api/nothing', 404];
        yield 'wrong method' => [true, 'PUT', '/api/tokens', 405];
        yield 'forged sign out' => [true, 'POST', '/logout?_csrf_token=forged', 403];
    }

    #[DataProvider('refusals')]
    public function testARefusalIsNotSent(bool $signedIn, string $method, string $address, int $status): void
    {
        $client = $signedIn ? self::signedInClient() : self::createClient();

        $client->jsonRequest($method, $address);

        self::assertResponseStatusCodeSame($status);
        self::assertSame([], self::events());
    }

    public function testAnHttpErrorOfTheServerIsSent(): void
    {
        $client = self::createClient();
        self::failOn(KernelEvents::CONTROLLER_ARGUMENTS, new ServiceUnavailableHttpException());

        $client->request('GET', '/login');

        self::assertResponseStatusCodeSame(503);
        self::onlyEvent();
    }

    public function testAFailedOperationOfABatchIsSentOnce(): void
    {
        $client = self::signedInClient();
        $client->disableReboot();
        $client->jsonRequest('POST', '/api/tokens', ['name' => 'Script']);
        $server = ['HTTP_AUTHORIZATION' => 'Bearer '.Json::string(Json::decode((string) $client->getResponse()->getContent()), 'token')];
        $client->getCookieJar()->clear();
        self::getContainer()->get('event_dispatcher')->addListener(KernelEvents::CONTROLLER_ARGUMENTS, static function (KernelEvent $event): void {
            if (!$event->isMainRequest() && str_contains($event->getRequest()->getContent(), 'Broken')) {
                throw new \RuntimeException('boom');
            }
        });

        $client->jsonRequest('POST', '/api/v1/tasks/batch', ['operations' => [['op' => 'create', 'title' => 'Fine'], ['op' => 'create', 'title' => 'Broken']]], $server);

        self::assertResponseIsSuccessful();
        self::assertSame([201, 500], array_column(Json::array(Json::decode((string) $client->getResponse()->getContent()), 'results'), 'status'));
        self::assertSame('boom', self::onlyEvent()->getExceptions()[0]->getValue());
    }

    public function testAFailedCommandIsNamedWithoutItsArgumentsNorTheDatabaseMessage(): void
    {
        $secret = self::secret();
        $application = new Application(self::bootKernel());
        $application->setAutoExit(false);

        $application->run(new ArgvInput(['bin/console', 'dbal:run-sql', 'SELECT * FROM '.$secret]), new NullOutput());

        $event = self::onlyEvent();
        self::assertSame('dbal:run-sql', $event->getTags()['console.command']);
        self::assertStringNotContainsString($secret, self::payload($event));
    }

    public function testWithAnEmptyDsnAFailureIsAnsweredAsUsualAndTheClientHasNowhereToSendIt(): void
    {
        self::setEnvironment('SENTRY_DSN', '');
        $client = self::createClient();
        self::failOn(KernelEvents::CONTROLLER_ARGUMENTS, new \RuntimeException('boom'));

        $client->request('GET', '/login');

        self::assertResponseStatusCodeSame(500);
        self::assertNull(SentrySdk::getClient()->getOptions()->getDsn());
    }

    public function testACallToAnotherServiceCarriesNoTracingHeader(): void
    {
        $server = stream_socket_server('tcp://127.0.0.1:0');
        self::assertIsResource($server);
        $client = self::getContainer()->get(HttpClientInterface::class);

        $response = $client->request('GET', 'http://'.stream_socket_get_name($server, false).'/', ['timeout' => 2]);
        foreach ($client->stream($response, 0.2) as $chunk) {
            if ($chunk->isTimeout()) {
                break;
            }
        }
        $connection = stream_socket_accept($server, 2);
        self::assertIsResource($connection);
        $sent = strtolower((string) fread($connection, 8192));
        fwrite($connection, "HTTP/1.1 200 OK\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");

        self::assertSame(200, $response->getStatusCode());
        self::assertStringStartsWith('get / http/', $sent);
        self::assertStringNotContainsString('sentry-trace', $sent);
        self::assertStringNotContainsString('baggage', $sent);
    }

    private static function failOn(string $moment, \Throwable $exception, int $priority = 0): void
    {
        self::getContainer()->get('event_dispatcher')->addListener($moment, static function (KernelEvent $event) use ($exception): void {
            if ($event->isMainRequest()) {
                throw $exception;
            }
        }, $priority);
    }

    private static function failWith(string $argument): never
    {
        throw new \RuntimeException('boom '.\strlen($argument));
    }

    private static function secret(): string
    {
        return 's'.bin2hex(random_bytes(8));
    }

    /**
     * @return list<Event>
     */
    private static function events(): array
    {
        return self::testService(FakeErrorTransport::class)->events();
    }

    /**
     * @template T of object
     *
     * @param class-string<T> $class
     *
     * @return T
     */
    private static function testService(string $class): object
    {
        $service = self::getContainer()->get($class);
        self::assertInstanceOf($class, $service);

        return $service;
    }

    private static function onlyEvent(): Event
    {
        $events = self::events();
        self::assertCount(1, $events);

        return $events[0];
    }

    private static function payload(Event $event): string
    {
        return new PayloadSerializer(new Options(['dsn' => self::DSN]))->serialize($event);
    }

    private static function setEnvironment(string $name, string $value): void
    {
        $_ENV[$name] = $_SERVER[$name] = $value;
        putenv($name.'='.$value);
    }
}
