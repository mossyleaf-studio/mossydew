# Operations

Read this before changing error reporting or profiling, or the Dockerfile, production image or deploy. Running the server is in [deploy/README.md](../../deploy/README.md).

## Error reporting

`sentry/sentry-symfony` (bundle in `prod` and `test` only, `config/packages/sentry.yaml`) sends unhandled exceptions, console failures and, in `prod`, Monolog `error`+ records to the error tracker of `SENTRY_DSN` (empty = off, so not a required variable), with `SENTRY_RELEASE` (the image `TAG`) and the environment `prod`. `Shared\Infrastructure\Monitoring\ErrorEventFilter` (`before_send`) drops what the app answers itself (`DomainException`, sign-in and access refusals, unique violations, HTTP under 500) and keeps of an event no user, breadcrumb, transaction name (it is the path, which can hold an invite token), request part but the method, or extra but the log channel, level and message; `ExceptionMessageScrubber` replaces the messages of database and HTTP client chains. Frame variables and tracing (which adds headers to outgoing calls) are off. A new `kernel.exception` listener must be listed in `ErrorEventFilterGuardTest`. Tests use `Tests\Support\FakeErrorTransport`.

## Profiling

- **Profile a request**: the dev image holds the [Turbofire](https://github.com/InjustFr/turbofire) extension, off without a token. `TURBOFIRE_TOKEN=scan make up`, then send the header `X-Turbofire: scan` with a request: its profile (exact calls, time and memory per function) lands in `var/turbofire/`. A command or a test run is traced with `TURBOFIRE_TRACE=1` instead. To judge the app's own code rather than Symfony's dev checks, serve it with `APP_ENV=prod` and `APP_DEBUG=0`. A new version of the extension is a new commit hash in the `turbofire-source` stage of the `Dockerfile`.
