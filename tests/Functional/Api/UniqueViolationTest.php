<?php

declare(strict_types=1);

namespace App\Tests\Functional\Api;

use App\Domain\Planning\Project;
use App\Domain\Planning\Task;
use App\Presentation\Api\UniqueConstraints;
use App\Presentation\Api\UniqueViolationListener;
use App\Tests\Support\Json;
use App\Tests\Support\SignsInClient;
use Doctrine\DBAL\Exception\ForeignKeyConstraintViolationException;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Event\PrePersistEventArgs;
use Doctrine\ORM\Events;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Event\ExceptionEvent;
use Symfony\Component\HttpKernel\HttpKernelInterface;
use Symfony\Component\Translation\LocaleSwitcher;
use Symfony\Contracts\Translation\TranslatorInterface;

final class UniqueViolationTest extends WebTestCase
{
    use SignsInClient;

    public function testEveryNamedConstraintHasAMessageOrAReason(): void
    {
        $named = [];
        foreach (self::getContainer()->get(EntityManagerInterface::class)->getMetadataFactory()->getAllMetadata() as $metadata) {
            $named = [...$named, ...array_filter(array_keys($metadata->table['uniqueConstraints'] ?? []), is_string(...))];
        }
        $listed = array_keys([...UniqueConstraints::MESSAGES, ...UniqueConstraints::REASONS]);

        self::assertSame([], array_values(array_diff($named, $listed)), \sprintf('Unique constraints without an entry: in %s, give each a message (MESSAGES, translated in translations/exceptions+intl-icu.{en,fr}.yaml) or the reason no user can hit it (REASONS).', UniqueConstraints::class));
        self::assertSame([], array_values(array_diff($listed, $named)), \sprintf('Constraints that no longer exist: remove them from %s.', UniqueConstraints::class));

        $translator = self::getContainer()->get('translator');
        foreach (['en', 'fr'] as $locale) {
            foreach ([...array_values(UniqueConstraints::MESSAGES), UniqueConstraints::GENERAL] as $key) {
                self::assertTrue($translator->getCatalogue($locale)->defines($key, 'exceptions'), "$key is missing in translations/exceptions+intl-icu.$locale.yaml.");
            }
        }
    }

    #[DataProvider('constraints')]
    public function testTheDetailSaysWhatWasSavedMeanwhile(string $constraint, string $locale, string $detail): void
    {
        $response = self::answer(self::violation("CREATE TEMP TABLE twice (x int CONSTRAINT $constraint UNIQUE); INSERT INTO twice VALUES (1), (1)"), $locale);

        self::assertNotNull($response);
        self::assertSame(409, $response->getStatusCode());
        self::assertSame('application/problem+json', $response->headers->get('Content-Type'));
        self::assertSame($detail, Json::string(Json::decode((string) $response->getContent()), 'detail'));
    }

    /**
     * @return iterable<array{string, string, string}>
     */
    public static function constraints(): iterable
    {
        yield ['project_owner_name', 'en', 'A project with this name has just been saved. Reload the page to see it.'];
        yield ['project_owner_name', 'fr', 'Un projet de ce nom vient d’être enregistré. Rechargez la page pour le voir.'];
        yield ['api_token_owner_name', 'en', 'A token with this name has just been saved. Reload the page to see it.'];
        yield ['api_token_owner_name', 'fr', 'Un jeton de ce nom vient d’être enregistré. Rechargez la page pour le voir.'];
        yield ['task_owner_external', 'en', 'A task with this external id has just been saved. Send the request again to get it.'];
        yield ['task_owner_external', 'fr', 'Une tâche avec cet identifiant externe vient d’être enregistrée. Renvoyez la requête pour l’obtenir.'];
        yield ['investigation_owner_open', 'en', 'A case has just been opened. Reload the page to work on it.'];
        yield ['investigation_owner_open', 'fr', 'Une enquête vient d’être ouverte. Rechargez la page pour la reprendre.'];
        yield ['anything_else', 'en', 'Something was saved twice at the same moment. Reload the page and try again.'];
        yield ['anything_else', 'fr', 'La même chose a été enregistrée deux fois au même moment. Rechargez la page et réessayez.'];
    }

    public function testAnotherDatabaseFailureIsLeftAlone(): void
    {
        $failure = self::failure('CREATE TEMP TABLE parent (x int PRIMARY KEY); CREATE TEMP TABLE child (x int REFERENCES parent); INSERT INTO child VALUES (1)');

        self::assertInstanceOf(ForeignKeyConstraintViolationException::class, $failure);
        self::assertNull(self::answer($failure, 'en'));
    }

    public function testAProjectSavedMeanwhileIsRefusedAndNotSavedTwice(): void
    {
        $client = self::signedInClient();
        $client->jsonRequest('POST', '/api/projects', ['name' => 'Work']);
        self::saveFirst($client, static fn (object $entity): ?string => $entity instanceof Project
            ? "INSERT INTO project SELECT (jsonb_populate_record(p, jsonb_build_object('id', gen_random_uuid(), 'name', 'Home'))).* FROM project p WHERE name = 'Work'"
            : null);

        $client->jsonRequest('POST', '/api/projects', ['name' => 'Home']);

        self::assertResponseStatusCodeSame(409);
        self::assertResponseHeaderSame('Content-Type', 'application/problem+json');
        self::assertSame(['title' => 'Not possible', 'status' => 409, 'detail' => 'A project with this name has just been saved. Reload the page to see it.'], Json::decode((string) $client->getResponse()->getContent()));
        $client->jsonRequest('GET', '/api/projects');
        self::assertEqualsCanonicalizing(['Work', 'Home'], array_column(Json::decode((string) $client->getResponse()->getContent()), 'name'));
    }

    public function testABatchOperationSavedMeanwhileStopsNothing(): void
    {
        $client = self::signedInClient();
        $client->jsonRequest('POST', '/api/tokens', ['name' => 'Script']);
        $server = ['HTTP_AUTHORIZATION' => 'Bearer '.Json::string(Json::decode((string) $client->getResponse()->getContent()), 'token')];
        $client->getCookieJar()->clear();
        $client->jsonRequest('POST', '/api/v1/tasks', ['title' => 'First', 'externalId' => 'first'], $server);
        self::saveFirst($client, static fn (object $entity): ?string => $entity instanceof Task && 'B' === $entity->title()
            ? \sprintf("INSERT INTO task SELECT (jsonb_populate_record(t, jsonb_build_object('id', gen_random_uuid(), 'external_id', '%s'))).* FROM task t WHERE title = 'First'", $entity->externalId())
            : null);

        $client->jsonRequest('POST', '/api/v1/tasks/batch', ['operations' => [
            ['op' => 'create', 'title' => 'A'],
            ['op' => 'create', 'title' => 'B', 'externalId' => 'b'],
            ['op' => 'create', 'title' => 'C'],
        ]], $server);

        self::assertResponseIsSuccessful();
        $results = Json::array(Json::decode((string) $client->getResponse()->getContent()), 'results');
        self::assertSame([201, 409, 201], array_column($results, 'status'));
        self::assertSame('A task with this external id has just been saved. Send the request again to get it.', Json::string($results, 1, 'problem', 'detail'));
        $client->jsonRequest('GET', '/api/v1/tasks', server: $server);
        self::assertEqualsCanonicalizing(['First', 'A', 'C'], array_column(Json::decode((string) $client->getResponse()->getContent()), 'title'));
    }

    /**
     * @param \Closure(object): ?string $twin
     */
    private static function saveFirst(KernelBrowser $client, \Closure $twin): void
    {
        $client->disableReboot();
        self::getContainer()->get(EntityManagerInterface::class)->getEventManager()->addEventListener(Events::prePersist, new class($twin) {
            /**
             * @param \Closure(object): ?string $twin
             */
            public function __construct(private readonly \Closure $twin)
            {
            }

            public function prePersist(PrePersistEventArgs $event): void
            {
                $sql = ($this->twin)($event->getObject());
                if (null !== $sql) {
                    $event->getObjectManager()->getConnection()->executeStatement($sql);
                }
            }
        });
    }

    private static function violation(string $statements): UniqueConstraintViolationException
    {
        $failure = self::failure($statements);
        self::assertInstanceOf(UniqueConstraintViolationException::class, $failure);

        return $failure;
    }

    private static function failure(string $statements): \Throwable
    {
        $connection = self::getContainer()->get(EntityManagerInterface::class)->getConnection();
        try {
            foreach (explode('; ', $statements) as $statement) {
                $connection->executeStatement($statement);
            }
        } catch (\Throwable $failure) {
            return $failure;
        }
        self::fail('The statements did not fail.');
    }

    private static function answer(\Throwable $thrown, string $locale): ?Response
    {
        self::getContainer()->get(LocaleSwitcher::class)->setLocale($locale);
        $event = new ExceptionEvent(self::getContainer()->get('kernel'), new Request(), HttpKernelInterface::MAIN_REQUEST, $thrown);
        (new UniqueViolationListener(self::getContainer()->get(TranslatorInterface::class)))($event);

        return $event->getResponse();
    }
}
