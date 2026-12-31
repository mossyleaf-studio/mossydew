<?php

declare(strict_types=1);

namespace App\Tests\Functional\Identity\Presentation\Web;

use App\Identity\Domain\UserRepository;
use App\Identity\Infrastructure\Security\SecurityUser;
use App\Tests\Support\ActsAsUser;
use App\Tests\Support\FakeAccounts;
use App\Tests\Support\Json;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class AuthenticationTest extends WebTestCase
{
    use ActsAsUser;

    public function testSignedOutApiCallsAreUnauthorized(): void
    {
        $client = self::createClient();

        $client->jsonRequest('GET', '/api/tasks/today');

        self::assertResponseStatusCodeSame(401);
        self::assertResponseHeaderSame('Content-Type', 'application/problem+json');
    }

    public function testSignedOutPagesSendToTheMossyleafAccount(): void
    {
        $client = self::createClient();

        $client->request('GET', '/stats');
        self::assertResponseRedirects('/login');
        $client->request('GET', '/login');

        $query = $this->authorizeQuery($client);
        self::assertSame(['code', 'mossydew', 'http://localhost/login/check', 'openid email profile', 'S256'], [$query['response_type'], $query['client_id'], $query['redirect_uri'], $query['scope'], $query['code_challenge_method']]);
        self::assertMatchesRegularExpression('/^[A-Za-z0-9_-]{22,}$/', $query['state']);
        self::assertMatchesRegularExpression('/^[A-Za-z0-9_-]{43}$/', $query['code_challenge']);
    }

    public function testAFileTheBrowserFetchesNeverStartsASignIn(): void
    {
        $client = self::createClient();

        $client->request('GET', '/favicon.ico', server: ['HTTP_SEC_FETCH_MODE' => 'no-cors', 'HTTP_SEC_FETCH_DEST' => 'image']);

        self::assertResponseStatusCodeSame(401);
        self::assertSame([], $client->getResponse()->headers->getCookies());
    }

    public function testAPageFetchedByTheServiceWorkerStillSendsToSignIn(): void
    {
        $client = self::createClient();

        $client->request('GET', '/', server: ['HTTP_SEC_FETCH_MODE' => 'same-origin']);

        self::assertResponseRedirects('/login');
    }

    public function testANewAccountSignsInAndLandsWhereItWasGoing(): void
    {
        $client = self::createClient();
        $client->request('GET', '/stats');
        $client->request('GET', '/login');
        $state = $this->authorizeQuery($client)['state'];

        $client->request('GET', '/login/check', ['state' => $state, 'code' => FakeAccounts::code(['sub' => 'account-1', 'email' => 'fern@example.com', 'name' => 'Fern'])]);

        self::assertResponseRedirects('/stats');
        $client->jsonRequest('GET', '/api/player');
        self::assertResponseIsSuccessful();
        self::assertNotNull(self::getContainer()->get(UserRepository::class)->findByAccountId('account-1'));
        self::assertNotNull($client->getCookieJar()->get('REMEMBERME'));
    }

    public function testAnExistingUserSignsInWithTheirEmail(): void
    {
        $client = self::createClient();
        $user = self::createUserFromBeforeAccounts('louis@example.com');
        $client->request('GET', '/login');

        $client->request('GET', '/login/check', ['state' => $this->authorizeQuery($client)['state'], 'code' => FakeAccounts::code(['sub' => 'account-1', 'email' => 'louis@example.com'])]);

        self::assertResponseRedirects('/');
        self::assertSame((string) $user->id(), (string) self::getContainer()->get(UserRepository::class)->findByAccountId('account-1')?->id());
    }

    public function testAnUnknownStateIsRefused(): void
    {
        $client = self::createClient();
        $client->request('GET', '/login');

        $client->request('GET', '/login/check', ['state' => 'forged', 'code' => FakeAccounts::code(['sub' => 'account-1', 'email' => 'fern@example.com'])]);
        self::assertResponseRedirects('/login');
        $client->followRedirect();

        self::assertSame('This sign-in took too long or was opened in another tab, please try again.', Json::string(self::props($client), 'error'));
        $client->jsonRequest('GET', '/api/player');
        self::assertResponseStatusCodeSame(401);
    }

    public function testAStateIsUsedOnlyOnce(): void
    {
        $client = self::createClient();
        $client->request('GET', '/login');
        $state = $this->authorizeQuery($client)['state'];
        $client->request('GET', '/login/check', ['state' => $state, 'code' => 'not-a-code']);
        $client->followRedirect();
        self::assertSame('Unable to sign in, please try again.', Json::string(self::props($client), 'error'));

        $client->request('GET', '/login/check', ['state' => $state, 'code' => FakeAccounts::code(['sub' => 'account-1', 'email' => 'fern@example.com'])]);
        $client->followRedirect();

        self::assertSame('This sign-in took too long or was opened in another tab, please try again.', Json::string(self::props($client), 'error'));
    }

    public function testTooManyPendingSignInsRefuseTheOldest(): void
    {
        $client = self::createClient();
        $states = [];
        for ($attempt = 0; $attempt < 6; ++$attempt) {
            $client->request('GET', '/login');
            $states[] = $this->authorizeQuery($client)['state'];
        }
        $code = FakeAccounts::code(['sub' => 'account-1', 'email' => 'fern@example.com']);

        $client->request('GET', '/login/check', ['state' => $states[0], 'code' => $code]);
        self::assertResponseRedirects('/login');
        $client->followRedirect();
        self::assertSame('This sign-in took too long or was opened in another tab, please try again.', Json::string(self::props($client), 'error'));

        $client->request('GET', '/login/check', ['state' => $states[1], 'code' => $code]);
        self::assertResponseRedirects('/');
    }

    public function testAnAccountWithoutANameIsCalledByItsUsernameAndKeepsItsTimeZone(): void
    {
        $client = self::createClient();
        $client->request('GET', '/login');

        $client->request('GET', '/login/check', ['state' => $this->authorizeQuery($client)['state'], 'code' => FakeAccounts::code(['sub' => 'account-1', 'email' => 'fern@example.com', 'preferred_username' => 'fern-moss', 'zoneinfo' => 'Asia/Tokyo'])]);

        $user = self::getContainer()->get(UserRepository::class)->findByAccountId('account-1');
        self::assertSame(['fern-moss', 'Asia/Tokyo'], [$user?->displayName(), $user?->settings()->timezone]);
    }

    public function testAnAccountWithoutAccessSeesWhy(): void
    {
        $client = self::createClient();
        $client->request('GET', '/login');

        $client->request('GET', '/login/check', ['state' => $this->authorizeQuery($client)['state'], 'error' => 'access_denied']);
        $client->followRedirect();

        self::assertSame('Your mossyleaf account does not have access to MossyDew yet. Ask the mossyleaf administrator to give you access.', Json::string(self::props($client), 'error'));
    }

    public function testAnEmailTakenByAnotherAccountIsExplained(): void
    {
        $client = self::createClient();
        self::createUser('louis@example.com');
        $client->request('GET', '/login');

        $client->request('GET', '/login/check', ['state' => $this->authorizeQuery($client)['state'], 'code' => FakeAccounts::code(['sub' => 'account-2', 'email' => 'louis@example.com'])]);
        $client->followRedirect();

        self::assertSame('An account already uses louis@example.com. Sign in instead.', Json::string(self::props($client), 'error'));
    }

    public function testSigningOutAlsoSignsOutOfTheMossyleafAccount(): void
    {
        $client = self::createClient();
        $client->request('GET', '/login');
        $code = FakeAccounts::code(['sub' => 'account-1', 'email' => 'fern@example.com']);
        $client->request('GET', '/login/check', ['state' => $this->authorizeQuery($client)['state'], 'code' => $code]);

        $client->request('POST', '/logout', ['_csrf_token' => $this->logoutToken($client)]);

        self::assertResponseRedirects('https://accounts.test/end-session?client_id=mossydew&id_token_hint=id.'.$code.'&post_logout_redirect_uri=http%3A%2F%2Flocalhost%2F');
        $client->getCookieJar()->clear();
        $client->jsonRequest('GET', '/api/player');
        self::assertResponseStatusCodeSame(401);
    }

    public function testSigningOutOfARememberedSessionStillEndsTheMossyleafSession(): void
    {
        $client = self::createClient();
        $client->loginUser(SecurityUser::fromUser(self::createUser()));

        $client->request('POST', '/logout', ['_csrf_token' => $this->logoutToken($client)]);

        self::assertResponseRedirects('https://accounts.test/end-session?client_id=mossydew');
    }

    public function testSignedInPagesAndDataAreNeverStoredByTheBrowser(): void
    {
        $client = self::createClient();
        $client->loginUser(SecurityUser::fromUser(self::createUser()));

        foreach (['/', '/inbox', '/api/player', '/api/tasks/inbox'] as $url) {
            $client->request('GET', $url);
            self::assertTrue($client->getResponse()->headers->hasCacheControlDirective('no-store'), $url);
        }
    }

    public function testThePageNamesItsOwnerWithoutTheEmail(): void
    {
        $client = self::createClient();
        $user = self::createUser();
        $client->loginUser(SecurityUser::fromUser($user));

        $client->request('GET', '/');

        self::assertSame((string) $user->id(), Json::string(Json::decode((string) $client->getCrawler()->filter('#app-session')->text()), 'id'));
    }

    public function testASessionStoredUnderTheFormerNameOfTheUserClassStillSignsIn(): void
    {
        $client = self::createClient();
        $client->loginUser(SecurityUser::fromUser(self::createUser()));
        $session = self::getContainer()->get('session.factory')->createSession();
        $session->setId((string) $client->getCookieJar()->get('MOCKSESSID')?->getValue());
        $current = 'O:'.\strlen(SecurityUser::class).':"'.SecurityUser::class.'"';
        $former = 'O:40:"App\Infrastructure\Security\SecurityUser"';
        $token = $session->get('_security_main');
        self::assertIsString($token);
        self::assertStringContainsString($current, $token);
        $session->set('_security_main', str_replace($current, $former, $token));
        $session->save();

        $client->jsonRequest('GET', '/api/player');

        self::assertResponseIsSuccessful();
    }

    public function testARememberMeCookieAloneSignsInAndOpensASession(): void
    {
        $client = self::createClient();
        $client->request('GET', '/login');
        $client->request('GET', '/login/check', ['state' => $this->authorizeQuery($client)['state'], 'code' => FakeAccounts::code(['sub' => 'account-1', 'email' => 'fern@example.com'])]);
        $remembered = $client->getCookieJar()->get('REMEMBERME');
        self::assertNotNull($remembered);
        $client->getCookieJar()->clear();
        $client->getCookieJar()->set($remembered);

        $client->jsonRequest('GET', '/api/player');
        self::assertResponseIsSuccessful();
        $client->getCookieJar()->expire('REMEMBERME');
        $client->jsonRequest('GET', '/api/player');
        self::assertResponseIsSuccessful();
    }

    private function logoutToken(KernelBrowser $client): string
    {
        $client->request('GET', '/settings');

        return Json::string(Json::decode((string) $client->getCrawler()->filter('#app-session')->text()), 'logoutToken');
    }

    /**
     * @return array<string, string>
     */
    private function authorizeQuery(KernelBrowser $client): array
    {
        $location = (string) $client->getResponse()->headers->get('Location');
        self::assertStringStartsWith('https://accounts.test/authorize?', $location);
        parse_str((string) parse_url($location, \PHP_URL_QUERY), $query);

        $strings = [];
        foreach ($query as $name => $value) {
            $strings[(string) $name] = \is_string($value) ? $value : '';
        }

        return $strings;
    }

    /**
     * @return array<mixed>
     */
    private static function props(KernelBrowser $client): array
    {
        return Json::decode((string) $client->getCrawler()->filter('#auth')->attr('data-props'));
    }
}
