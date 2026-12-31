<?php

declare(strict_types=1);

namespace App\Shared\Infrastructure\Monitoring;

use App\Shared\Domain\Exception\DomainException;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Sentry\Event;
use Sentry\EventHint;
use Symfony\Component\DependencyInjection\Attribute\Autoconfigure;
use Symfony\Component\HttpFoundation\RequestStack;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\Security\Core\Exception\AccessDeniedException;
use Symfony\Component\Security\Core\Exception\AuthenticationException;
use Symfony\Component\Security\Core\Exception\LogoutException;

#[Autoconfigure(public: true)]
final readonly class ErrorEventFilter
{
    private const array KEPT_REQUEST_PARTS = ['method' => true];

    private const array KEPT_EXTRAS = ['monolog.channel' => true, 'monolog.level' => true, 'monolog.message' => true];

    public function __construct(
        private ExceptionMessageScrubber $scrubber,
        private RequestStack $requests,
    ) {
    }

    public function __invoke(Event $event, ?EventHint $hint = null): ?Event
    {
        if ($this->isExpected($hint?->exception)) {
            return null;
        }

        $event->setUser(null);
        $event->setTransaction(null);
        $event->setBreadcrumb([]);
        $event->setRequest(array_intersect_key($event->getRequest(), self::KEPT_REQUEST_PARTS));
        $event->setExtra(array_intersect_key($event->getExtra(), self::KEPT_EXTRAS));
        $this->tagRoute($event);
        ($this->scrubber)($event, $hint?->exception);

        return $event;
    }

    private function isExpected(?\Throwable $exception): bool
    {
        return $exception instanceof DomainException
            || $exception instanceof AuthenticationException
            || $exception instanceof AccessDeniedException
            || $exception instanceof LogoutException
            || $exception instanceof UniqueConstraintViolationException
            || ($exception instanceof HttpExceptionInterface && $exception->getStatusCode() < 500);
    }

    private function tagRoute(Event $event): void
    {
        $route = $this->requests->getCurrentRequest()?->attributes->get('_route');

        if (\is_string($route)) {
            $event->setTag('route', $route);
        }
    }
}
