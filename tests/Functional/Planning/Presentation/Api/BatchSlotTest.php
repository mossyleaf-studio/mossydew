<?php

declare(strict_types=1);

namespace App\Tests\Functional\Planning\Presentation\Api;

use App\Identity\Infrastructure\Security\SecurityUser;
use App\Planning\Domain\Exception\BatchAlreadyRunning;
use App\Planning\Domain\Task;
use App\Planning\Infrastructure\Persistence\Doctrine\DoctrineBatchSlot;
use App\Tests\Support\Json;
use App\Tests\Support\OpensAnotherConnection;
use App\Tests\Support\SignsInClient;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class BatchSlotTest extends WebTestCase
{
    use OpensAnotherConnection;
    use SignsInClient;

    public function testABatchSentWhileAnotherRunsCreatesNothing(): void
    {
        $client = self::createClient();
        $user = self::createUser();
        $client->loginUser(SecurityUser::fromUser($user));
        $client->jsonRequest('POST', '/api/tokens', ['name' => 'Script']);
        $token = Json::string(Json::decode((string) $client->getResponse()->getContent()), 'token');
        $client->getCookieJar()->clear();
        $other = self::otherConnection();
        $other->executeQuery('SELECT pg_advisory_lock(?, hashtext(?))', [DoctrineBatchSlot::NAMESPACE, (string) $user->id()]);
        $client->catchExceptions(false);

        try {
            $client->jsonRequest('POST', '/api/v1/tasks/batch', ['operations' => [['op' => 'create', 'title' => 'A']]], ['HTTP_AUTHORIZATION' => "Bearer $token"]);
            self::fail('The second batch was accepted.');
        } catch (BatchAlreadyRunning) {
            self::assertSame(0, self::getContainer()->get(EntityManagerInterface::class)->getRepository(Task::class)->count());
        } finally {
            $other->close();
        }
    }
}
