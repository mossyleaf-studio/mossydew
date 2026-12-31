<?php

declare(strict_types=1);

namespace App\Shared\Presentation\Api;

use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Event\RequestEvent;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Contracts\Translation\TranslatorInterface;

#[AsEventListener(event: KernelEvents::REQUEST, priority: 6)]
final readonly class LimitRequestBody
{
    private const int MEBIBYTE = 1_048_576;
    private const int LIMIT = self::MEBIBYTE;
    private const array LIMITS = [
        'api_imports_super_productivity' => 16 * self::MEBIBYTE,
        'api_v1_tasks_batch' => 16 * self::MEBIBYTE,
    ];

    public function __construct(private TranslatorInterface $translator)
    {
    }

    public function __invoke(RequestEvent $event): void
    {
        if (!$event->isMainRequest()) {
            return;
        }

        $request = $event->getRequest();
        $limit = self::LIMITS[$request->attributes->getString('_route')] ?? self::LIMIT;

        if (self::exceeds($request, $limit)) {
            $event->setResponse(new ProblemResponse(
                $this->translator->trans('problem.too_large.title'),
                Response::HTTP_REQUEST_ENTITY_TOO_LARGE,
                $this->translator->trans('problem.too_large.detail', ['limit' => intdiv($limit, self::MEBIBYTE)]),
            ));
        }
    }

    private static function exceeds(Request $request, int $limit): bool
    {
        return (int) $request->headers->get('Content-Length') > $limit
            || \strlen((string) stream_get_contents($request->getContent(true), $limit + 1)) > $limit;
    }
}
