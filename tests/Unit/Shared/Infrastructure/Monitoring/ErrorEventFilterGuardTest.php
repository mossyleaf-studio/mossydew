<?php

declare(strict_types=1);

namespace App\Tests\Unit\Shared\Infrastructure\Monitoring;

use App\Shared\Domain\Exception\InvalidDay;
use App\Shared\Domain\Exception\NotFound;
use App\Shared\Infrastructure\Monitoring\ErrorEventFilter;
use App\Shared\Infrastructure\Monitoring\ExceptionMessageScrubber;
use App\Shared\Presentation\Api\DomainExceptionListener;
use App\Shared\Presentation\Api\UniqueViolationListener;
use App\Tests\Support\DriverFailure;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use PHPUnit\Framework\TestCase;
use Sentry\Event;
use Sentry\EventHint;
use Symfony\Component\Finder\Finder;
use Symfony\Component\HttpFoundation\RequestStack;

final class ErrorEventFilterGuardTest extends TestCase
{
    public function testEveryExceptionListenerIsAccountedFor(): void
    {
        $listeners = [];
        foreach ((new Finder())->files()->in(__DIR__.'/../../../../../src')->name('*.php')->contains('/KernelEvents::EXCEPTION|ExceptionEvent|kernel\.exception/') as $file) {
            $listeners[] = $file->getFilenameWithoutExtension();
        }
        sort($listeners);

        $known = array_map(static fn (string $class): string => substr($class, (int) strrpos($class, '\\') + 1), array_keys(self::answered()));
        sort($known);

        self::assertSame($known, $listeners, 'a kernel.exception listener is new: list the exceptions it answers in answered() so ErrorEventFilter drops them');
    }

    public function testErrorReportingDropsEveryExceptionAListenerAnswers(): void
    {
        foreach (self::answered() as $listener => $exceptions) {
            foreach ($exceptions as $exception) {
                self::assertNull(
                    (new ErrorEventFilter(new ExceptionMessageScrubber(), new RequestStack()))(Event::createEvent(), EventHint::fromArray(['exception' => $exception])),
                    $listener.' answers '.$exception::class.' itself: the filter must drop it',
                );
            }
        }
    }

    /**
     * @return array<class-string, list<\Throwable>>
     */
    private static function answered(): array
    {
        return [
            DomainExceptionListener::class => [new InvalidDay('x'), new NotFound('task', 'x')],
            UniqueViolationListener::class => [new UniqueConstraintViolationException(new DriverFailure('duplicate key', '23505'), null)],
        ];
    }
}
