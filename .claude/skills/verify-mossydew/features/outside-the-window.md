# Outside the browser window

Parts of MossyDew that are not the web page in a desktop browser. None of them can be driven by this helper; they are listed so the map is complete.

## Sub-features

- `android-app` a WebView on the production site with a Today widget (`Today's list is clear`, `Open MossyDew to sign in`, `Can't reach MossyDew`).
- `ios-app` an iPad and iPhone app, a WKWebView with a Today widget.
- `widget-tick` ticking a task from the widget completes it on the server.
- `widget-next` the widget shows the suggested next task in ADHD mode.
- `widget-feed` `GET /widget/today` with a per-device bearer token feeds both widgets; without a token it answers 401 or 403.
- `installable-app` the web app manifest and an offline shell make the site installable.
- `herbarium-import` console command `app:herbarium:import` (run by a person) downloads the moss photos.
- `sync` the page refetches on focus and every minute while visible, so two devices on one account converge.

## How to get to it (user POV)

- The apps are built on the Mac (`make apk`, `make ios`) and point at the production site: never at this stack.
- The install button is in Settings. The widget token is created in the app.

## Driving it with verify

No journey. Only `widget-feed` is checked, in `steps/settings.mjs`: `/widget/today` without a token answers 401 or 403. The rest needs a device, Xcode or the Android SDK, a production site, or a third-party app.

## Gotchas

- Do not point an app at the verify stack: it targets production hosts.
- The console command downloads from iNaturalist: a real outside service, do not run it here.
