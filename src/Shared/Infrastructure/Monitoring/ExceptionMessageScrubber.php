<?php

declare(strict_types=1);

namespace App\Shared\Infrastructure\Monitoring;

use Doctrine\DBAL\Driver\Exception as DriverException;
use Doctrine\DBAL\Exception as DbalException;
use Sentry\Event;
use Symfony\Contracts\HttpClient\Exception\ExceptionInterface as HttpClientException;

final readonly class ExceptionMessageScrubber
{
    private const array CARRIERS_OF_DATA = [DbalException::class, DriverException::class, \PDOException::class, HttpClientException::class];

    public function __invoke(Event $event, ?\Throwable $exception): void
    {
        if (!$this->carriesData($exception)) {
            return;
        }

        foreach ($event->getExceptions() as $bag) {
            $bag->setValue($bag->getType());
        }
        $event->setExtra(array_diff_key($event->getExtra(), ['monolog.message' => true]));
    }

    private function carriesData(?\Throwable $exception): bool
    {
        for ($cause = $exception; null !== $cause; $cause = $cause->getPrevious()) {
            if (array_any(self::CARRIERS_OF_DATA, static fn (string $class): bool => $cause instanceof $class)) {
                return true;
            }
        }

        return false;
    }
}
