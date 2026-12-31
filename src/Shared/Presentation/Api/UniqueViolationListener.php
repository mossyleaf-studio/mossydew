<?php

declare(strict_types=1);

namespace App\Shared\Presentation\Api;

use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Event\ExceptionEvent;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Contracts\Translation\TranslatorInterface;

#[AsEventListener(event: KernelEvents::EXCEPTION)]
final readonly class UniqueViolationListener
{
    public function __construct(private TranslatorInterface $translator)
    {
    }

    public function __invoke(ExceptionEvent $event): void
    {
        $exception = $event->getThrowable();

        if (!$exception instanceof UniqueConstraintViolationException) {
            return;
        }

        preg_match('/"([^"]+)"/', $exception->getMessage(), $quoted);

        $event->setResponse(new ProblemResponse(
            $this->translator->trans('problem.business_rule'),
            Response::HTTP_CONFLICT,
            $this->translator->trans(UniqueConstraints::MESSAGES[$quoted[1] ?? ''] ?? UniqueConstraints::GENERAL, [], 'exceptions'),
        ));
    }
}
