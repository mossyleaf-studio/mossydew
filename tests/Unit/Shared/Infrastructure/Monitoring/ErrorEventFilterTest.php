<?php

declare(strict_types=1);

namespace App\Tests\Unit\Shared\Infrastructure\Monitoring;

use App\Shared\Domain\Exception\InvalidDay;
use App\Shared\Infrastructure\Monitoring\ErrorEventFilter;
use App\Shared\Infrastructure\Monitoring\ExceptionMessageScrubber;
use App\Tests\Support\DriverFailure;
use Doctrine\DBAL\Exception\ConnectionException;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Sentry\Breadcrumb;
use Sentry\Event;
use Sentry\EventHint;
use Sentry\ExceptionDataBag;
use Sentry\UserDataBag;
use Symfony\Component\HttpClient\Exception\TransportException;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\RequestStack;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Exception\ServiceUnavailableHttpException;
use Symfony\Component\Security\Core\Exception\AccessDeniedException;
use Symfony\Component\Security\Core\Exception\AuthenticationException;
use Symfony\Component\Security\Core\Exception\LogoutException;

final class ErrorEventFilterTest extends TestCase
{
    /**
     * @return iterable<string, array{\Throwable}>
     */
    public static function expected(): iterable
    {
        yield 'domain' => [new InvalidDay('x')];
        yield 'not found' => [new NotFoundHttpException()];
        yield 'forbidden' => [new AccessDeniedHttpException()];
        yield 'access denied' => [new AccessDeniedException()];
        yield 'authentication' => [new AuthenticationException()];
        yield 'logout' => [new LogoutException('Invalid CSRF token.')];
        yield 'saved twice' => [new UniqueConstraintViolationException(new DriverFailure('duplicate key', '23505'), null)];
    }

    #[DataProvider('expected')]
    public function testItDropsWhatTheApplicationAnswersItself(\Throwable $exception): void
    {
        self::assertNull(self::filter(Event::createEvent(), $exception));
    }

    public function testItKeepsAServerFailure(): void
    {
        $event = Event::createEvent();

        self::assertSame($event, self::filter($event, new ServiceUnavailableHttpException()));
    }

    public function testItKeepsOfAnEventNothingThatNamesAPersonOrHoldsWhatTheyWrote(): void
    {
        $event = Event::createEvent();
        $event->setUser(UserDataBag::createFromUserIdentifier('someone@example.com'));
        $event->setTransaction('/friends/join/abc');
        $event->setBreadcrumb([new Breadcrumb(Breadcrumb::LEVEL_INFO, Breadcrumb::TYPE_DEFAULT, 'console', 'app:import secret')]);
        $event->setRequest(['method' => 'POST', 'url' => 'https://app.test/friends/join/abc?code=1', 'query_string' => 'code=1', 'headers' => ['Cookie' => ['a=1']], 'cookies' => ['a' => '1'], 'data' => 'body', 'env' => ['REMOTE_ADDR' => '203.0.113.7']]);
        $event->setExtra(['monolog.channel' => 'app', 'monolog.level' => 'ERROR', 'monolog.message' => 'Sync of {task} failed', 'monolog.context' => ['email' => 'someone@example.com'], 'monolog.extra' => ['token' => 'abc'], 'Full command' => 'app:import secret']);

        self::filter($event);

        self::assertNull($event->getUser());
        self::assertNull($event->getTransaction());
        self::assertSame([], $event->getBreadcrumbs());
        self::assertSame(['method' => 'POST'], $event->getRequest());
        self::assertSame(['monolog.channel' => 'app', 'monolog.level' => 'ERROR', 'monolog.message' => 'Sync of {task} failed'], $event->getExtra());
    }

    public function testItNamesTheRouteOfTheRequestInProgress(): void
    {
        $requests = new RequestStack();
        $requests->push(new Request(attributes: ['_route' => 'api_tasks_list']));
        $event = Event::createEvent();

        (new ErrorEventFilter(new ExceptionMessageScrubber(), $requests))($event);

        self::assertSame(['route' => 'api_tasks_list'], $event->getTags());
    }

    /**
     * @return iterable<string, array{\Throwable}>
     */
    public static function carriersOfData(): iterable
    {
        yield 'Doctrine' => [new ConnectionException(new DriverFailure('password=secret', '08006'), null)];
        yield 'driver' => [new DriverFailure('Key (email)=(someone@example.com)', '23503')];
        yield 'PDO, as the session storage throws it' => [new \PDOException('Key (sess_id)=(secret)')];
        yield 'HTTP client' => [new TransportException('Could not resolve host https://api.test/?token=secret')];
        yield 'a cause in the chain' => [new \RuntimeException('Saving secret failed', previous: new \LogicException('secret', previous: new \PDOException('secret')))];
    }

    #[DataProvider('carriersOfData')]
    public function testItReplacesTheMessagesOfADatabaseOrHttpFailureByTheirClass(\Throwable $exception): void
    {
        $event = Event::createEvent();
        for ($bags = [], $cause = $exception; null !== $cause; $cause = $cause->getPrevious()) {
            $bags[] = new ExceptionDataBag($cause);
        }
        $event->setExceptions($bags);
        $event->setExtra(['monolog.channel' => 'app', 'monolog.message' => 'Failed: '.$exception->getMessage()]);

        self::filter($event, $exception);

        foreach ($event->getExceptions() as $bag) {
            self::assertSame($bag->getType(), $bag->getValue());
        }
        self::assertSame(['monolog.channel' => 'app'], $event->getExtra());
    }

    public function testItKeepsTheMessageOfAnotherFailure(): void
    {
        $exception = new \LogicException('broken invariant');
        $event = Event::createEvent();
        $event->setExceptions([new ExceptionDataBag($exception)]);

        self::filter($event, $exception);

        self::assertSame('broken invariant', $event->getExceptions()[0]->getValue());
    }

    private static function filter(Event $event, ?\Throwable $exception = null): ?Event
    {
        return (new ErrorEventFilter(new ExceptionMessageScrubber(), new RequestStack()))($event, EventHint::fromArray(['exception' => $exception]));
    }
}
