# Security

Read this before changing sign-in, sessions, users, tokens or a query on user-owned data. Browser test sign-in is in [testing.md](testing.md).

## Sign-in and sessions

- **Sign-in = mossyleaf accounts** (Authentik at `accounts.mossyleaf.studio`, project `~/Sites/mossyleaf-studio/accounts`, shared with MossyTrunk): no password, sign-up or invitation code here. `/login` redirects there (OIDC code flow + PKCE, `OidcSingleSignOn` of the bundle below), `/login/check` (`AccountsAuthenticator`) exchanges the code, reads userinfo and runs `SignInHandler` (rules: `docs/business/accounts.md` A1, A1b). Config: `ACCOUNTS_URL`, `OIDC_*` env vars.
- Dev and e2e use a mock OIDC server (`oidc` service, http://localhost:8091): type `demo` (fixture account) or any name plus claims `{"email": "…", "name": "…"}` for a new account. PHPUnit uses `Tests\Support\FakeAccounts` (`https://accounts.test`).
- The code shared with the other mossyleaf apps is the Composer package `mossyleaf-studio/sign-in-bundle` (namespace `Mossyleaf\SignIn`, repository https://github.com/mossyleaf-studio/sign-in-bundle, whose README says what an app must provide): change it there, release a version, then run `docker compose exec php composer update mossyleaf-studio/sign-in-bundle` here. `AccountsAuthenticator`, `UserProvider`, `SignInHandler`, `LoginController` and `AuthenticationEntryPoint` stay in `src`.
- Session firewall with the `AccountsAuthenticator`, sessions in PostgreSQL (`PdoSessionHandler`), remember-me always on (so phones stay signed in), CSRF logout that also ends the mossyleaf session. The JSON API uses the session cookie; `SameOriginGuard` rejects cross-site writes.

## Owner scoping

- **Owner scoping**: every user-owned aggregate (`Task`, `Project`, …) has an `owner`; Doctrine repositories/read ports filter through `Shared\Infrastructure\Persistence\Doctrine\OwnerScope` (a new query must too). Another user's id answers 404. Two checks hold it: `make rules` (`restricted` in `rules.json`: a Doctrine query outside `OwnerScope::restrict()`, or SQL on a table without `owner_id = :owner`; a deliberate exception is listed there, in `allow` with its reason in `allowReasons`) and `tests/Functional/Shared/Infrastructure/Persistence/OwnerFiltersTest.php`, which calls every public reader as another user: a new reader needs its row there.
