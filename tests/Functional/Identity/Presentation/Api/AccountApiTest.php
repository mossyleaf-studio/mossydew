<?php

declare(strict_types=1);

namespace App\Tests\Functional\Identity\Presentation\Api;

use App\Tests\Support\Json;
use App\Tests\Support\SignsInClient;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class AccountApiTest extends WebTestCase
{
    use SignsInClient;

    public function testChangeSettings(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('PATCH', '/api/me/settings', ['timezone' => 'Asia/Tokyo', 'language' => 'fr', 'theme' => ['background' => '#1d201b', 'accent' => '#93bb6c']]);
        self::assertResponseStatusCodeSame(204);

        $client->jsonRequest('PATCH', '/api/me/settings', ['design' => 'cozy', 'icons' => 'phosphor', 'mysteries' => true, 'adhdMode' => true]);
        self::assertResponseStatusCodeSame(204);

        $session = Json::decode($client->request('GET', '/today')->filter('#app-session')->text());
        self::assertEquals([
            'timezone' => 'Asia/Tokyo', 'language' => 'fr', 'theme' => ['background' => '#1d201b', 'accent' => '#93bb6c'],
            'design' => 'cozy', 'icons' => 'phosphor', 'mysteries' => true, 'adhdMode' => true,
        ], Json::array($session, 'settings'));

        $client->jsonRequest('PATCH', '/api/me/settings', ['timezone' => 'Asia/Calcutta']);
        self::assertResponseStatusCodeSame(204);

        $client->jsonRequest('PATCH', '/api/me/settings', ['timezone' => 'Mars/Olympus']);
        self::assertResponseStatusCodeSame(422);
    }

    public function testChangingNothingChangesNothing(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('PATCH', '/api/me/settings', []);

        self::assertResponseStatusCodeSame(204);
    }

    public function testARefusedChangeSavesNothing(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('PATCH', '/api/me/settings', ['adhdMode' => true, 'design' => 'brutalist']);
        self::assertResponseStatusCodeSame(422);

        $session = Json::decode($client->request('GET', '/today')->filter('#app-session')->text());
        self::assertFalse(Json::at($session, 'settings', 'adhdMode'));
    }

    public function testSettingsMustBeJson(): void
    {
        $client = self::signedInClient();

        $client->request('PATCH', '/api/me/settings', server: ['CONTENT_TYPE' => 'application/json'], content: '{');

        self::assertResponseStatusCodeSame(400);
    }

    public function testChooseLowEnergy(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('PUT', '/api/me/low-energy', ['on' => true]);
        self::assertResponseStatusCodeSame(204);

        $client->jsonRequest('PUT', '/api/me/low-energy', ['on' => 'yes']);
        self::assertResponseStatusCodeSame(422);

        $client->jsonRequest('PUT', '/api/me/low-energy', []);
        self::assertResponseStatusCodeSame(204);
    }
}
