------------------------------ MODULE Rewards ------------------------------
EXTENDS Integers, FiniteSets

Requests == {"phone", "tablet", "undo", "friend"}
Completes == {"phone", "tablet"}
Tasks == {"watered", "planted"}
TaskOf == [r \in {"phone", "tablet", "undo"} |-> IF r = "undo" THEN "planted" ELSE "watered"]
Bonus == 10
Nobody == "nobody"

VARIABLES done, xp, dew, goal, bonus, lock, pc, sawDone, sawXp

vars == <<done, xp, dew, goal, bonus, lock, pc, sawDone, sawXp>>

Rows == {"player", "goal", "greenhouse"}
LockSteps == {"lock player", "lock goal", "lock greenhouse"}
RowOf == [s \in LockSteps |-> CASE s = "lock player" -> "player" [] s = "lock goal" -> "goal" [] OTHER -> "greenhouse"]
After == [s \in LockSteps \cup {"read task", "read player"} |->
  CASE s = "lock player" -> "read task"
    [] s = "read task" -> "read player"
    [] s = "read player" -> "lock goal"
    [] s = "lock goal" -> "lock greenhouse"
    [] OTHER -> "commit"]

First(r) == IF r = "friend" THEN "lock goal" ELSE "lock player"

Init ==
  /\ done = [t \in Tasks |-> t = "planted"]
  /\ xp = 1
  /\ dew = 1
  /\ goal = 1
  /\ bonus = 0
  /\ lock = [row \in Rows |-> Nobody]
  /\ pc = [r \in Requests |-> First(r)]
  /\ sawDone = [r \in Requests |-> FALSE]
  /\ sawXp = [r \in Requests |-> 0]

Go(r, step) == pc' = [pc EXCEPT ![r] = step]

ReadTask(r) ==
  /\ pc[r] = "read task"
  /\ sawDone' = [sawDone EXCEPT ![r] = done[TaskOf[r]]]
  /\ IF done[TaskOf[r]] = (r \in Completes)
       THEN /\ Go(r, "refused")
            /\ lock' = [row \in DOMAIN lock |-> IF lock[row] = r THEN Nobody ELSE lock[row]]
       ELSE /\ Go(r, After["read task"])
            /\ UNCHANGED lock
  /\ UNCHANGED <<done, xp, dew, goal, bonus, sawXp>>

ReadPlayer(r) ==
  /\ pc[r] = "read player"
  /\ sawXp' = [sawXp EXCEPT ![r] = xp]
  /\ Go(r, After["read player"])
  /\ UNCHANGED <<done, xp, dew, goal, bonus, lock, sawDone>>

TakeLock(r, step) ==
  /\ pc[r] = step
  /\ lock[RowOf[step]] = Nobody
  /\ lock' = [lock EXCEPT ![RowOf[step]] = r]
  /\ Go(r, After[step])
  /\ UNCHANGED <<done, xp, dew, goal, bonus, sawDone, sawXp>>

Release(r) == lock' = [row \in DOMAIN lock |-> IF lock[row] = r THEN Nobody ELSE lock[row]]

CommitComplete(r) ==
  /\ r \in Completes
  /\ pc[r] = "commit"
  /\ done' = [done EXCEPT ![TaskOf[r]] = TRUE]
  /\ xp' = sawXp[r] + 1
  /\ dew' = dew + 1
  /\ goal' = goal + 1
  /\ Release(r)
  /\ Go(r, "answered")
  /\ UNCHANGED <<bonus, sawDone, sawXp>>

CommitReopen(r) ==
  /\ r = "undo"
  /\ pc[r] = "commit"
  /\ done' = [done EXCEPT ![TaskOf[r]] = FALSE]
  /\ xp' = IF sawXp[r] > 0 THEN sawXp[r] - 1 ELSE 0
  /\ dew' = dew - 1
  /\ goal' = goal - 1
  /\ Release(r)
  /\ Go(r, "answered")
  /\ UNCHANGED <<bonus, sawDone, sawXp>>

CommitFriend(r) ==
  /\ r = "friend"
  /\ pc[r] = "commit"
  /\ dew' = dew + Bonus
  /\ bonus' = Bonus
  /\ Release(r)
  /\ Go(r, "answered")
  /\ UNCHANGED <<done, xp, goal, sawDone, sawXp>>

Ended == {"answered", "refused"}
AllEnded == \A r \in Requests : pc[r] \in Ended
NothingRuns == \A r \in Requests : pc[r] \in Ended \cup {First(r)}

Blocks(a, b) == \E step \in LockSteps : pc[a] = step /\ lock[RowOf[step]] = b

Stuck == \E a, b \in Requests : a # b /\ Blocks(a, b) /\ Blocks(b, a)

Rest == (AllEnded \/ Stuck) /\ UNCHANGED vars

Next ==
  \/ \E r \in {"phone", "tablet", "undo"} : ReadTask(r)
  \/ \E r \in {"phone", "tablet", "undo"} : ReadPlayer(r)
  \/ \E r \in Requests, step \in LockSteps : TakeLock(r, step)
  \/ \E r \in Requests : CommitComplete(r)
  \/ \E r \in Requests : CommitReopen(r)
  \/ \E r \in Requests : CommitFriend(r)
  \/ Rest

Spec == Init /\ [][Next]_vars

TasksDone == Cardinality({t \in Tasks : done[t]})

DewIsOncePerTask == NothingRuns => dew = TasksDone + bonus
XpIsOncePerTask == NothingRuns => xp = TasksDone
GoalIsOncePerTask == NothingRuns => goal = TasksDone
NoDeadlock == ~Stuck
=============================================================================
