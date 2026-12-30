<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api\V1;

use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Event\RequestEvent;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Component\Validator\Exception\ValidationFailedException;
use Symfony\Component\Validator\Validator\ValidatorInterface;

#[AsEventListener(event: KernelEvents::REQUEST, priority: 5)]
final readonly class CheckBatchBody
{
    private const int MAX_VALUES = 50 * BatchTasksPayload::MAX_OPERATIONS;

    public function __construct(private ValidatorInterface $validator)
    {
    }

    public function __invoke(RequestEvent $event): void
    {
        $request = $event->getRequest();
        if (!$event->isMainRequest() || 'api_v1_tasks_batch' !== $request->attributes->get('_route') || !self::isDecoded($request)) {
            return;
        }

        $body = $request->getContent();
        if (!json_validate($body)) {
            throw new BadRequestHttpException('Request payload contains invalid "json" data.');
        }

        if (self::holdsTooManyValues($body)) {
            $this->refuseAsTooManyOperations();
        }
    }

    private static function isDecoded(Request $request): bool
    {
        $type = trim(explode(';', (string) $request->headers->get('Content-Type'), 2)[0]);

        return null !== $request->getContentTypeFormat() && 1 === preg_match('#[/+-](?:json|(?:wb)?xml)$#Di', $type);
    }

    private static function holdsTooManyValues(string $json): bool
    {
        $outsideTexts = preg_replace('/"[^"]*+"/', '', str_replace(['\\\\', '\\"'], '', $json));

        return null === $outsideTexts
            || substr_count($outsideTexts, ',') + substr_count($outsideTexts, '[') + substr_count($outsideTexts, '{') > self::MAX_VALUES;
    }

    private function refuseAsTooManyOperations(): never
    {
        $payload = new BatchTasksPayload(array_fill(0, BatchTasksPayload::MAX_OPERATIONS + 1, null));
        $violations = $this->validator->validate($payload);
        $messages = array_map(static fn ($violation): string => (string) $violation->getMessage(), [...$violations]);

        throw HttpException::fromStatusCode(Response::HTTP_UNPROCESSABLE_ENTITY, implode("\n", $messages), new ValidationFailedException($payload, $violations));
    }
}
