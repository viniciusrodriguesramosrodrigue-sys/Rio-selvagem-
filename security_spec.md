# Security Spec — Rio Selvagem

## 1. Data Invariants
1. Every `/users/{uid}` document belongs strictly to `request.auth.uid == uid`, requires `request.auth.token.email_verified == true`, and can never be read or listed by any other user (PII isolation for `birthDate`).
2. `displayName` must be 2–32 chars; `birthDate` must match `^\d{4}-\d{2}-\d{2}$`; `skin` must contain exact allowed keys with valid hex colors and enum `hatStyle`.
3. `createdAt` and `uid` are immutable on update; `createdAt` and `updatedAt` must equal `request.time`.
4. Every `/users/{uid}/saves/{saveId}` document (`saveId == 'main'`) requires the parent `/users/{uid}` profile to exist on create, enforces strict key allowlists, bounds all array sizes (`ownedRods <= 20`, `ownedReels <= 20`, `ownedBoats <= 10`, `ownedLures <= 20`, `completedQuestIds <= 50`, `keepnet <= 24`), and denies `list`.

## 2. Dirty Dozen Payloads (Must All Be Denied)
1. Unauthenticated read of `/users/abc`
2. Authenticated User A reading User B's `/users/userB` (PII leak)
3. Authenticated User A listing `/users` collection
4. Unverified email user creating `/users/userA` (`email_verified == false`)
5. Creating `/users/userA` with spoofed `uid: "userB"`
6. Creating `/users/userA` with ghost field `isAdmin: true`
7. Creating `/users/userA` with invalid `birthDate: "99/99"`
8. Creating `/users/userA` with invalid `skin.hatStyle: "crown"` or oversized hex string
9. Updating `/users/userA` changing immutable `uid` or `createdAt`
10. Updating `/users/userA` with client-forged `updatedAt` instead of `request.time`
11. Creating `/users/userA/saves/main` with `keepnet.size() == 25` (exceeds max 24)
12. Creating `/users/userA/saves/invalid_id` or with `money: -500` or shadow field `cheat: true`
