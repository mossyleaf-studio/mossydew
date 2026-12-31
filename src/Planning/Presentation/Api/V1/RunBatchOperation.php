<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api\V1;

use App\Planning\Presentation\Api\V1\Exception\RefusedOperation;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;
use App\Shared\Presentation\Api\ProblemResponse;
use Psr\Log\LoggerInterface;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\HttpKernelInterface;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Contracts\Translation\TranslatorInterface;

final readonly class RunBatchOperation
{
    private const array ENDPOINTS = [
        'create' => ['POST', '/api/v1/tasks'],
        'edit' => ['PATCH', '/api/v1/tasks/%s'],
        'complete' => ['POST', '/api/v1/tasks/%s/complete'],
        'reopen' => ['POST', '/api/v1/tasks/%s/reopen'],
        'delete' => ['DELETE', '/api/v1/tasks/%s'],
    ];

    public function __construct(
        private HttpKernelInterface $kernel,
        private AtomicChange $atomicChange,
        private Transaction $transaction,
        private TranslatorInterface $translator,
        private LoggerInterface $logger,
    ) {
    }

    /**
     * @return array<string, mixed>
     */
    public function __invoke(mixed $operation, string $locale): array
    {
        $response = $this->respond(\is_array($operation) ? $operation : [], $locale);
        $body = json_decode((string) $response->getContent(), true);

        return ['status' => $response->getStatusCode(), $response->isSuccessful() ? 'task' : 'problem' => $body];
    }

    /**
     * @param array<mixed> $operation
     */
    private function respond(array $operation, string $locale): Response
    {
        $name = $operation['op'] ?? null;
        if (!\is_string($name) || !isset(self::ENDPOINTS[$name])) {
            return $this->problem(Response::HTTP_UNPROCESSABLE_ENTITY, 'problem.business_rule', 'problem.unknown_operation');
        }
        [$method, $path] = self::ENDPOINTS[$name];

        try {
            return $this->atomicChange->apply(fn (): Response => $this->send($method, $path, $operation, $locale));
        } catch (RefusedOperation $refused) {
            return $refused->response->getStatusCode() < Response::HTTP_INTERNAL_SERVER_ERROR ? $refused->response : $this->unexpected();
        } catch (\Throwable $failure) {
            $this->logger->error('A batch operation failed.', ['exception' => $failure]);

            return $this->unexpected();
        } finally {
            $this->transaction->discard();
        }
    }

    /**
     * @param array<mixed> $operation
     */
    private function send(string $method, string $path, array $operation, string $locale): Response
    {
        $id = $operation['id'] ?? null;
        $id = \is_string($id) && 1 === preg_match('/^'.Requirement::ULID.'$/D', $id) ? $id : '-';
        $request = Request::create(
            \sprintf($path, $id),
            $method,
            server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'],
            content: json_encode((object) array_diff_key($operation, ['op' => true, 'id' => true]), \JSON_THROW_ON_ERROR),
        );
        $request->setLocale($locale);

        $response = $this->kernel->handle($request, HttpKernelInterface::SUB_REQUEST);
        if (!$response->isSuccessful()) {
            throw new RefusedOperation($response);
        }

        return $response;
    }

    private function unexpected(): ProblemResponse
    {
        return $this->problem(Response::HTTP_INTERNAL_SERVER_ERROR, 'problem.unexpected.title', 'problem.unexpected.detail');
    }

    private function problem(int $status, string $title, string $detail): ProblemResponse
    {
        return new ProblemResponse($this->translator->trans($title), $status, $this->translator->trans($detail));
    }
}
