# MossyDew — running on a server

This folder is all a server needs: `compose.yaml` runs the app image (FrankenPHP, assets built in) and a PostgreSQL 18 database. No source checkout, no PHP or Node on the host.

## Prerequisites

- Docker Engine with the Compose plugin (`docker compose version`).
- A [mossyleaf accounts](../../accounts/deploy/README.md) server (Authentik) with the `mossydew` OIDC application: people sign in there.
- A reverse proxy (Caddy, nginx, Traefik…) that terminates HTTPS and forwards to the port you choose below.

## First install

```bash
mkdir -p ~/mossydew && cd ~/mossydew
# copy compose.yaml, .env.dist and README.md here (`make deploy-files DEPLOY_HOST=user@server` from a dev machine does it)
cp .env.dist .env
chmod 600 .env
```

Fill `.env`:

| Variable | Value |
|---|---|
| `IMAGE` / `TAG` | Image to run, e.g. `docker.io/injust/mossydew` / `latest` or a commit tag |
| `APP_PORT` | Host port the app listens on (the proxy targets it) |
| `APP_BIND` | `0.0.0.0` when the proxy is on another machine, `127.0.0.1` when it runs on this server |
| `TRUSTED_PROXIES` | Who may set `X-Forwarded-*`: the proxy IP/CIDR (e.g. `203.0.113.10`), `private_ranges`, or `REMOTE_ADDR` (trust whoever connects — only when a firewall lets nothing but the proxy reach `APP_PORT`) |
| `DEFAULT_URI` | Public URL, e.g. `https://mossydew.example.com` (used in email links) |
| `APP_SECRET` | `openssl rand -hex 32` |
| `POSTGRES_PASSWORD` | `openssl rand -hex 24` (`POSTGRES_DB` / `POSTGRES_USER` can stay `app`) |
| `OIDC_CLIENT_SECRET` | Client secret of the `mossydew` application in mossyleaf accounts (`MOSSYDEW_CLIENT_SECRET` in its `.env`) |
| `ACCOUNTS_URL` | Optional, defaults to `https://accounts.mossyleaf.studio`. Setting it here changes only the accounts link shown in the app: the image fixes the `OIDC_*_URL` addresses when it is built. To use another accounts server, set `ACCOUNTS_URL` and these full addresses: `OIDC_AUTHORIZE_URL` (`<accounts>/application/o/authorize/`), `OIDC_TOKEN_URL` (`<accounts>/application/o/token/`), `OIDC_USERINFO_URL` (`<accounts>/application/o/userinfo/`) and `OIDC_LOGOUT_URL` (`<accounts>/application/o/mossydew/end-session/`). `OIDC_TOKEN_URL` and `OIDC_USERINFO_URL` alone can point to an internal address, to reach Authentik without leaving the network |
| `SENTRY_DSN` | Optional, empty = error reporting off. The DSN of your Sentry-compatible error tracker (see [Operations](#operations)) |

Never change `APP_SECRET` or `POSTGRES_PASSWORD` after the first start: sessions, remember-me cookies and the database depend on them. Keep a copy of `.env` with your backups.

## Start

```bash
docker compose pull
docker compose up -d
docker compose logs -f app
```

On every start the app waits for the database, runs pending migrations, warms the cache, then serves HTTP on `APP_PORT`. It refuses to start while `APP_SECRET`, `OIDC_CLIENT_SECRET` or `DEFAULT_URI` is empty: `docker compose logs app` names each one to set in `.env`.

## Accounts

There is no sign-up, password or invitation in MossyDew: people sign in with their mossyleaf account. To let someone in, invite them in mossyleaf accounts with the `mossydew` group (`make invite EMAIL=… NAME=… GROUPS=mossydew` in `accounts`). Their first sign-in creates their MossyDew profile.

Users created before mossyleaf accounts keep all their data: the first time they sign in with an account that has **the same email**, MossyDew links it to them. So invite every existing user with the email they already use here (`docker compose exec -T database psql -U app app -c 'select email from app_user where account_id is null'` lists those not linked yet).

## Reverse proxy

The app speaks plain HTTP. The proxy must forward `Host` and the `X-Forwarded-For`, `X-Forwarded-Proto` and `X-Forwarded-Host` headers, and its IP must match `TRUSTED_PROXIES`; otherwise the app thinks it is served over HTTP and rejects form and API submissions from the HTTPS origin.

A worker reads the whole request body before answering, and there are only 3 of them: the proxy should receive a body in full before passing it on, or a few uploads that never finish stop the app for everyone. nginx does this by default; Caddy needs `request_buffers`. The app also gives up on a body that takes more than 60 seconds to arrive.

Caddy:

```caddyfile
mossydew.example.com {
    reverse_proxy app-server:8080 {
        request_buffers 16MiB
    }
}
```

nginx (its default body limit, 1 MB, would refuse imports and batches that the app accepts):

```nginx
server {
    listen 443 ssl;
    server_name mossydew.example.com;
    client_max_body_size 16m;

    location / {
        proxy_pass http://app-server:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
    }
}
```

## Memory

`compose.yaml` caps the app at 2 GiB, swap included (`mem_limit` and `memswap_limit`), and runs 3 PHP workers (`FRANKENPHP_WORKERS`). If the app goes over the limit, only its container is stopped, and `restart: unless-stopped` starts it again; the database is not touched.

These numbers go together: `workers x memory_limit + shared <= limit`. `memory_limit` is 512 MB (`docker/php/app.ini`), and `shared` is what the workers have in common (opcache, APCu, the web server and its request buffers). A worker gives back the memory PHP keeps aside after each request (`ReleaseWorkerMemory`), or an idle worker would hold what its largest request used on top of the next one. Whoever changes one number changes the others. A server that needs other values sets them in its `compose.override.yaml`.

## Update / rollback

`main` only takes pull requests (a ruleset refuses direct pushes, allows squash merges only and requires the CI `gate` job of [`pr.yml`](../.github/workflows/pr.yml), which runs only the tools that read what changed: `bin/ci_plan.py`); a push to `main` only warms the build cache ([`main.yml`](../.github/workflows/main.yml)). `make release` tags up-to-date origin/main `vYYYY.MM.DD.HHMM` and pushes the tag; its run builds the image and publishes `docker.io/injust/mossydew:<tag>` and `:latest` ([`release.yml`](../.github/workflows/release.yml)). `make deploy` refuses an image that is not published, so only tested releases reach the server. The image is public: the server pulls it without `docker login`.

From a dev machine, once the Actions run for the tag is green:

```bash
make deploy      # defaults to DEPLOY_HOST=debian@duprat.cloud DEPLOY_DIR=/mnt/mossydew REMOTE_DOCKER="sudo -n docker"; override them for another server
```

It writes `IMAGE` and `TAG` (the release tag on HEAD, else the short commit; override with `TAG=<tag>`) into the server `.env`, pulls the image and restarts the app. By hand on the server:

```bash
TAG=<tag> docker compose pull app && TAG=<tag> docker compose up -d
```

`latest` is the most recent release; rolling back means starting a previous tag. Migrations only move forward: restore a backup before rolling back across a schema change.

## Operations

With `SENTRY_DSN` set, a failed request or console command and every log of level `error` or above are sent to the error tracker, with the environment `prod` and the release (`SENTRY_RELEASE`, which `compose.yaml` sets to `TAG`). Refusals the app answers itself are not sent: broken business rules, sign-in and access refusals, values saved twice at the same moment, HTTP errors under 500. An event holds the exception or log message, the stack trace without variable values, and the route or command name; never the user, IP address, address visited, headers, cookies, query string, request body, command line or log context, nor the message of a database or HTTP client exception. The filter is `src/Shared/Infrastructure/Monitoring/ErrorEventFilter.php`. Each report is sent before the answer, with a 1 second timeout: a tracker that hangs slows down failing requests only.

```bash
docker compose ps
docker compose logs -f app
docker compose exec -T database pg_dump -U app app | gzip > backup-$(date +%F).sql.gz
gunzip -c backup.sql.gz | docker compose exec -T database psql -U app app
docker compose down            # stop, data kept
docker compose down -v         # stop and DELETE the database
```

## duprat.cloud setup

On `debian@duprat.cloud` the app does not publish a port: `compose.override.yaml` (server only) joins the shared proxy network `web` with the alias `mossydew`, and the `mossydew.mossyleaf.studio` block of the Caddyfile (repo `duprat-cloud`, `proxy/conf/Caddyfile`) proxies to `mossydew:80`. Caddy issues and renews the TLS certificate itself. That block needs `request_buffers 16MiB` too (see "Reverse proxy").

```yaml
services:
  app:
    ports: !reset []
    networks:
      default:
      proxy:
        aliases:
          - mossydew
networks:
  proxy:
    name: web
    external: true
```
