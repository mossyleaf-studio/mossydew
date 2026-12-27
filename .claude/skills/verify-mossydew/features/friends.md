# Friends and shared goals

Friends see each other's level, XP, streak and herbarium size, and can share goals: a number of tasks to complete together before a date.

## Sub-features

- `invite` `Invite a friend`: `Create an invitation link`, the link (one use, 7 days), `Copy the link`, toast `Link copied.`; when the browser refuses the copy, error toast `Couldn’t copy. Select the text and copy it yourself.` and the link stays on screen.
- `join` page `Friend invitation`: `<name> invites you to be friends...` and `Accept`; afterwards both users are friends.
- `friends-list` `Your friends`: level, name, XP, streak, species; `No friends yet`.
- `remove-friend` `Remove <name> from your friends` with confirm `You no longer see each other’s progress`, button `Remove friend`.
- `goals` `Shared goals`: progress bar `N of M tasks`, members and their counts, `Until <date>`, `Reached <date>`, `Ended <date> without reaching it`, `Leave “<title>”` with confirm, button `Leave the goal` (`Your next tasks no longer count for it` while active; `The goal is deleted` for the last member).
- `new-goal` dialog `New goal`: `Goal`, `Tasks to complete together` (starts at 20), `Ends on` (starts 14 days ahead), `With` (friends as toggles, all pressed at the start), `Start the goal`; with nobody pressed: `Choose at least one friend.` Needs a friend: `Invite a friend first to share a goal.`
- `goal-reached` toast `Shared goal reached: “<title>”! Everyone gets a new moss and dew.`

## How to get to it (user POV)

- Rail `Friends` (`/friends`). The invitation link is `/friends/join/<token>`, opened by the invited person, signed in.
- `New goal` appears only once the user has at least one friend.

## Driving it with verify

The new goal dialog has a fixed footer (`Cancel`, `Start the goal`) and asks `Leave without saving?` once changed.

Preconditions: `verify reset` (no friends). Needs a second account: `session('fern-tour', { email, name })` in the steps.

- **Tour.** Demo creates a link and reads it from the page, the second session opens it, checks `Friend invitation` and accepts, demo sees Fern in the list, opens `New goal`, fills it (date via `Open the calendar`; Fern is already pressed), starts it, leaves it, removes Fern.
- Handles: `.friends__invite code` for the link; buttons by name.

## Gotchas

- To see the copy failure: `page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new DOMException('denied', 'NotAllowedError')); })` before pressing `Copy the link`.
- A new second account has an empty herbarium and level 1; its name comes from the claims.
- The goal date must be after today; the tour picks the 15th of next month.
- `goal-reached` and the moss reward are listed but not driven: it needs tasks completed by every member.
