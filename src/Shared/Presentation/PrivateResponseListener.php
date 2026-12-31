<?php

declare(strict_types=1);

namespace App\Shared\Presentation;

use Symfony\Bundle\SecurityBundle\Security;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpKernel\Event\ResponseEvent;
use Symfony\Component\HttpKernel\KernelEvents;

final readonly class PrivateResponseListener
{
    public function __construct(private Security $security)
    {
    }

    #[AsEventListener(event: KernelEvents::RESPONSE)]
    public function neverStore(ResponseEvent $event): void
    {
        if ($event->isMainRequest() && null !== $this->security->getUser()) {
            $event->getResponse()->headers->addCacheControlDirective('no-store');
        }
    }
}
