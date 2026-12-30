<?php

declare(strict_types=1);

namespace App\Tests\Functional\Identity\Presentation\Web;

use App\Identity\Domain\Theme;
use App\Identity\Domain\User;
use App\Identity\Infrastructure\Security\SecurityUser;
use App\Tests\Support\Json;
use App\Tests\Support\SignsInClient;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class ThemeTest extends WebTestCase
{
    use SignsInClient;

    public function testPagesUseTheDefaultThemeUntilOneIsChosen(): void
    {
        $client = self::signedInClient();

        $crawler = $client->request('GET', '/today');

        self::assertNull($crawler->filter('html')->attr('style'));
        $session = Json::decode($crawler->filter('#app-session')->text());
        self::assertNull(Json::at($session, 'settings', 'theme'));
        self::assertNull($crawler->filter('html')->attr('data-design'));
        self::assertSame('classic', Json::string($session, 'settings', 'design'));
        self::assertSame('lucide', Json::string($session, 'settings', 'icons'));
        self::assertFalse(Json::at($session, 'settings', 'mysteries'));
        self::assertFalse(Json::at($session, 'settings', 'adhdMode'));
    }

    public function testChooseMysteriesFlagsEveryPageAfterAFullReload(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('PATCH', '/api/me/settings', ['mysteries' => true]);
        self::assertResponseStatusCodeSame(204);

        foreach (['/today', '/mysteries', '/today'] as $path) {
            $crawler = $client->request('GET', $path);
            self::assertTrue(Json::at(Json::decode($crawler->filter('#app-session')->text()), 'settings', 'mysteries'));
        }

        $client->jsonRequest('PATCH', '/api/me/settings', ['mysteries' => false]);

        $crawler = $client->request('GET', '/today');
        self::assertFalse(Json::at(Json::decode($crawler->filter('#app-session')->text()), 'settings', 'mysteries'));
    }

    public function testChooseAdhdModeFlagsEveryPageAfterAFullReload(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('PATCH', '/api/me/settings', ['adhdMode' => true]);
        self::assertResponseStatusCodeSame(204);

        foreach (['/today', '/settings', '/today'] as $path) {
            $crawler = $client->request('GET', $path);
            self::assertTrue(Json::at(Json::decode($crawler->filter('#app-session')->text()), 'settings', 'adhdMode'));
        }

        $client->jsonRequest('PATCH', '/api/me/settings', ['adhdMode' => false]);

        $crawler = $client->request('GET', '/today');
        self::assertFalse(Json::at(Json::decode($crawler->filter('#app-session')->text()), 'settings', 'adhdMode'));
    }

    public function testChooseDesignAndIconsStoresThemAndStylesThePages(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('PATCH', '/api/me/settings', ['design' => 'cozy']);
        $client->jsonRequest('PATCH', '/api/me/settings', ['icons' => 'phosphor']);

        $crawler = $client->request('GET', '/today');
        self::assertSame('cozy', $crawler->filter('html')->attr('data-design'));
        $session = Json::decode($crawler->filter('#app-session')->text());
        self::assertSame('cozy', Json::string($session, 'settings', 'design'));
        self::assertSame('phosphor', Json::string($session, 'settings', 'icons'));
    }

    public function testChooseThemeStoresItAndColoursThePages(): void
    {
        $client = self::createClient();
        $user = self::createUser();
        $client->loginUser(SecurityUser::fromUser($user));

        $client->jsonRequest('PATCH', '/api/me/settings', ['theme' => ['background' => '#1D201B', 'accent' => '#93bb6c']]);
        self::assertResponseStatusCodeSame(204);

        $entityManager = self::getContainer()->get(EntityManagerInterface::class);
        $entityManager->clear();
        self::assertEquals(new Theme('#1d201b', '#93bb6c'), $entityManager->find(User::class, $user->id())?->settings()->theme);

        $crawler = $client->request('GET', '/today');
        self::assertSame('--theme-background: #1d201b; --theme-accent: #93bb6c; color-scheme: dark', $crawler->filter('html')->attr('style'));
        $session = Json::decode($crawler->filter('#app-session')->text());
        self::assertSame('#1d201b', Json::string($session, 'settings', 'theme', 'background'));
        self::assertSame('#93bb6c', Json::string($session, 'settings', 'theme', 'accent'));
    }

    public function testChooseThemeRejectsAColourThatIsNotAHexCode(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('PATCH', '/api/me/settings', ['theme' => ['background' => 'white', 'accent' => '#93bb6c']], ['HTTP_ACCEPT_LANGUAGE' => 'fr']);

        self::assertResponseStatusCodeSame(422);
        $response = Json::decode((string) $client->getResponse()->getContent());
        self::assertSame('Couleur invalide « white » : utilisez un code hexadécimal comme #5b7f3a.', Json::string($response, 'detail'));
    }
}
