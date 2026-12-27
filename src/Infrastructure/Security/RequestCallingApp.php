<?php

declare(strict_types=1);

namespace App\Infrastructure\Security;

use App\Application\Identity\CallingApp;
use Symfony\Component\HttpFoundation\RequestStack;

final readonly class RequestCallingApp implements CallingApp
{
    public const string ATTRIBUTE = '_calling_app';

    public function __construct(private RequestStack $requests)
    {
    }

    public function externalIdPrefix(): string
    {
        $prefix = $this->requests->getMainRequest()?->attributes->get(self::ATTRIBUTE);
        if (!\is_string($prefix)) {
            throw new \LogicException('No app is calling: this is only reachable with an API token.');
        }

        return $prefix;
    }
}
