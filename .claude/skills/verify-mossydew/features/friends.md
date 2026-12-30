# Friends and shared goals

Friends see each other's level, XP, streak and herbarium size, and can share goals: a number of tasks to complete together before a date.

## Sub-features

- `invite` `Invite a friend`: `Create an invitation link`, the link (one use, 7 days), `Copy the link`, toast `Link copied.`; when the browser refuses the copy, error toast `Couldn’t copy. Select the text and copy it yourself.` and the link stays on screen.
- `join` page `Friend invitation`: `<name> invites you to be friends...` and `Accept`; afterwards both users are friends. A refused invitation (unknown, expired, used, one's own, from an existing friend) shows its reason and a `Back to friends` link; a cut or mistyped link says it is incomplete or mistyped, with the same link; when the server cannot be reached, `This page could not be loaded` and `Try again`. When `Accept` meets a server error or cannot reach the server, an error toast shows and the invitation and `Accept` stay.
- `friends-list` `Your friends`: level, name, XP, streak, species; `No friends yet`.
- `remove-friend` `Remove <name> from your friends` with confirm `You no longer see each other’s progress`, button `Remove friend`.
- `goals` `Shared goals`: progress bar `N of M tasks`, members and their counts, `Members who left: N` with its own muted part of the bar once a member who had counted tasks has left, `Until <date>`, `Reached <date>`, `Ended <date> without reaching it`, `Leave “<title>”` with confirm, button `Leave the goal` (`Your next tasks no longer count for it` while active; `The goal is deleted` for the last member). Leaving a goal already left elsewhere shows `This shared goal no longer exists.` and the goal leaves the page.
- `new-goal` dialog `New goal`: `Goal`, `Tasks to complete together` (starts at 20), `Ends on` (starts 14 days ahead), `With` (friends as toggles, all pressed at the start), `Start the goal`; with nobody pressed: `Choose at least one friend.` Needs a friend: `Invite a friend first to share a goal.`
- `goal-reached` toast `Shared goal reached: “<title>”! Everyone gets a new moss and dew.`

## How to get to it (user POV)

- Rail `Friends` (`/friends`). The invitation link is `/friends/join/<token>`, opened by the invited person, signed in.
- `New goal` appears only once the user has at least one friend.

## Driving it with verify

Preconditions: `verify reset`.

```
.claude/skills/verify-mossydew/scripts/verify run .claude/skills/verify-mossydew/steps/friends.mjs
```

- **Journey drives.** `demo` creates an invitation link, the second account `fern` opens and accepts it, `demo` sees Fern, starts a goal (date picked in the calendar), leaves it and removes Fern.
- Handles: `.friends__invite code` for the link; buttons by name.
- **Not driven.** pressing `Copy the link` and its failure; a used or expired link; progress, `Reached` and `Ended` of a goal; `Choose at least one friend.` and `Invite a friend first`; `goal-reached` (needs tasks completed by every member).

## Gotchas

- To see the copy failure: `page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new DOMException('denied', 'NotAllowedError')); })` before pressing `Copy the link`.
- A new second account has an empty herbarium and level 1; its name comes from the claims.
- The goal date must be after today; the journey picks the 15th of next month.
