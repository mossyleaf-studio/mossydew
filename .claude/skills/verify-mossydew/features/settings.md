# Settings and Credits

Everything the user chooses for their account: the day's time zone, language, sound, drop zones, optional modes, colours, design and icons, an import, the API tokens, the install button, the account, and the credits.

## Sub-features

- `account-email` the subtitle is the account e-mail.
- `timezone` select `Time zone`: sets when the day starts for Today, streaks and deadlines. Lists the browser's zones plus `UTC` and the account's own, which is always the selected one. Saved with `Time zone saved.` Dates and times of past events (API tokens, `Collected on`, `Unlocked on`, `Reached`, a pot's planting date) show in this zone, the token list at once.
- `language` select `Language`: English or French, the whole UI.
- `sound` switch `Dewdrop sound when a task is done` (browser storage only).
- `drop-zones-switch` switch `Drop zones` with the hint `Drag a task onto a quadrant or a project from a side panel, on wide screens.`: on by default, hides the side section of drop zones, browser storage only.
- `mysteries-switch` switch `Moss Mysteries` (see Mysteries).
- `adhd-switch` switch `ADHD mode`, the sheet `ADHD mode is on`, the button `What ADHD mode changes` (see ADHD mode).
- `appearance` `Theme` (Moss, Terracotta, Fjord, Plum, Night), `Design` (Classic, Cozy), `Icons` (Lucide, Phosphor); saved with `Appearance saved.` and applied on all devices.
- `import` `Import from Super Productivity`: `Choose a backup file…`, result `Imported: N · New projects: N · Already there: N`, `This file is not a Super Productivity backup.`; while it is read and sent the button is disabled and reads `Import in progress…`; error toasts for more than 5,000 open tasks (`Up to 5,000 open tasks in one import…`), a body over 16 MiB (`This is too large to send: the limit is 16 MiB.`) and a second import of the same user (`An import is already running…`).
- `api-tokens` `API access`: field `App name`, `Add a token`, the token shown once with `Copy` (toast `Copied.`, or when the browser refuses the copy the error toast `Couldn’t copy. Select the text and copy it yourself.` with the token still on screen), one line per token with `Created <date>`, a muted `Never used` or `Last used <date, time>`, and `Revoke` (confirmed in a dialog `Revoke the token of <name>?`, `<name> can no longer reach your tasks and projects`, button `Revoke token`); `You already have a token called “<name>”.`
- `install` `Install MossyDew` button, or the manual hint for Safari, Chrome and Edge; `MossyDew is installed on this device.`
- `manage-account` link `Manage my mossyleaf account`.
- `sign-out` button `Sign out`, which also ends the mossyleaf session and clears the account from the device (accounts.md A2b).
- `credits` link `Credits and licences` opens `/credits`: fonts, icons, libraries, the sound note, and a licence line per moss photo (`Moss photos`). The rail keeps Settings lit.

## How to get to it (user POV)

- Rail `Settings` (`/settings`), the phone drawer, `Turn it on in Settings` on Mysteries.
- `Credits and licences` at the end of Settings.
- `What ADHD mode changes` shows only while the mode is on. `Install MossyDew` depends on the browser offering installation.

## Driving it with verify

Preconditions: `verify reset`. The tour covers all of it except the file chooser, sign out and install.

- **Page.** Labels by text; switches by `getByRole('switch', { name })`; selects are `getByRole('combobox')` (first is Time zone, second Language).
- **Appearance.** `getByRole('radiogroup', { name: 'Theme' | 'Design' | 'Icons' }).getByRole('radio', { name })`; `data-design="cozy"` on `<html>`. The tour restores Moss, Classic, Lucide.
- **Language.** Choose `Français`, expect the heading `Réglages` or `Paramètres`, choose English back.
- **API access.** `getByLabel('App name')`, `Add a token`, the token in `.api-tokens__secret code`; `Revoke the token of <name>`, then `Revoke token` in the `alertdialog`. A new token reads `Never used`; after `curl -H 'Authorization: Bearer <token>' <base>/api/v1/projects` and a reload it reads `Last used …` (`SELECT name, last_used_at FROM api_token` is null before the call, set after). Proof row: `SELECT name, length(hash) FROM api_token` has the row, then none after revoking.
- **Credits.** Heading `Credits`, text `Moss photos`.

## Gotchas

- An API token is shown once; the tour revokes it again.
- To see the copy failure: `page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new DOMException('denied', 'NotAllowedError')); })` before pressing `Copy`.
- Switching the language changes the UI at once but not the URLs.
- `Choose a backup file…`, a real import, `Sign out`, `Manage my mossyleaf account` (leaves the app) and `Install MossyDew` are listed but not driven.
