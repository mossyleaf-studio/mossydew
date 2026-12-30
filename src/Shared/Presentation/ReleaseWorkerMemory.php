<?php

declare(strict_types=1);

namespace App\Shared\Presentation;

use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpKernel\KernelEvents;

#[AsEventListener(event: KernelEvents::TERMINATE, priority: -1024)]
final readonly class ReleaseWorkerMemory
{
    public function __invoke(): void
    {
        gc_collect_cycles();
        gc_mem_caches();
    }
}
