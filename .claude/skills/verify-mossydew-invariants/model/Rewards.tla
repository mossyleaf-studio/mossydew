------------------------------ MODULE Rewards ------------------------------
EXTENDS Integers, FiniteSets

CONSTANTS LockFirst, SameOrder

Requests == {"phone", "tablet", "undo", "friend"}
Completes == {"phone", "tablet"}
Tasks == {"watered", "planted"}
TaskOf == [r \in {"phone", "tablet", "undo"} |-> IF r = "undo" THEN "planted" ELSE "watered"]
Bonus == 10
Nobody == "nobody"

VARIABLES done, xp, dew, goal, bonus, lock, pc, sawDone, sawXp

vars == <<done, xp, dew, goal, bonus, lock, pc, sawDone, sawXp>>

First(r) == IF LockFirst \/ r = "friend" THEN "lock 1" ELSE "read task"

Init ==
  /\ done = [t \in Tasks |-> t = "planted"]
  /\ xp = 1
  /\ dew = 1
  /\ goal = 1
  /\ bonus = 0
  /\ lock = [row \in {"goal", "greenhouse"} |-> Nobody]
  /\ pc = [r \in Requests |-> First(r)]
  /\ sawDone = [r \in Requests |-> FALSE]
  /\ sawXp = [r \in Requests |-> 0]

Order(r) == IF r = "undo" /\ ~SameOrder THEN <<"greenhouse", "goal">> ELSE <<"goal", "greenhouse">>

Go(r, step) == pc' = [pc EXCEPT ![r] = step]

ReadTask(r) ==
  /\ pc[r] = "read task"
  /\ sawDone' = [sawDone EXCEPT ![r] = done[TaskOf[r]]]
  /\ IF done[TaskOf[r]] = (r \in Completes)
       THEN /\ Go(r, "refused")
            /\ lock' = [row \in DOMAIN lock |-> IF lock[row] = r THEN Nobody ELSE lock[row]]
       ELSE /\ Go(r, "read player")
            /\ UNCHANGED lock
  /\ UNCHANGED <<done, xp, dew, goal, bonus, sawXp>>

ReadPlayer(r) ==
  /\ pc[r] = "read player"
  /\ sawXp' = [sawXp EXCEPT ![r] = xp]
  /\ Go(r, IF LockFirst THEN "commit" ELSE "lock 1")
  /\ UNCHANGED <<done, xp, dew, goal, bonus, lock, sawDone>>

TakeLock(r, n) ==
  /\ pc[r] = IF n = 1 THEN "lock 1" ELSE "lock 2"
  /\ lock[Order(r)[n]] = Nobody
  /\ lock' = [lock EXCEPT ![Order(r)[n]] = r]
  /\ Go(r, IF n = 1 THEN "lock 2" ELSE IF LockFirst /\ r # "friend" THEN "read task" ELSE "commit")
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

Waits(r, row) == \E n \in {1, 2} : pc[r] = (IF n = 1 THEN "lock 1" ELSE "lock 2") /\ Order(r)[n] = row /\ lock[row] \notin {Nobody, r}

Stuck == \E a, b \in Requests : a # b /\ Waits(a, "goal") /\ lock["goal"] = b /\ Waits(b, "greenhouse") /\ lock["greenhouse"] = a

Rest == (AllEnded \/ Stuck) /\ UNCHANGED vars

Next ==
  \/ \E r \in {"phone", "tablet", "undo"} : ReadTask(r)
  \/ \E r \in {"phone", "tablet", "undo"} : ReadPlayer(r)
  \/ \E r \in Requests, n \in {1, 2} : TakeLock(r, n)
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
