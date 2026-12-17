# CivicPulse AI — Firestore Security Specification (TDD)

## 1. Data Invariants
1. Every document in `users`, `gmailConnections`, `settings`, `complaints`, `incidents`, `routingLogs`, and `evaluationRuns` belongs strictly to a single authenticated employee (`request.auth.uid == ownerId`).
2. `request.auth != null` AND `request.auth.token.email_verified == true` is required for all reads and writes.
3. No employee may list, read, create, update, or delete any document owned by another employee (`resource.data.ownerId == request.auth.uid`).
4. User profiles cannot self-escalate roles (`role == 'officer'` on create, immutable on update).
5. `ownerId`, `uid`, and `createdAt` are immutable once created.
6. `createdAt` and `updatedAt` timestamps must match `request.time`.
7. `routingLogs` and `evaluationRuns` are append-only audit/benchmark records (no client updates or deletes).
8. Document IDs are bounded (`<= 128` chars, `^[a-zA-Z0-9_\\-]+$`) and all string/array fields have strict size limits.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. Unauthenticated read on `/complaints/{id}` -> PERMISSION_DENIED.
2. Cross-tenant `get` by Employee B on Employee A's `/complaints/{id}` -> PERMISSION_DENIED.
3. Cross-tenant `list` without matching `ownerId == request.auth.uid` -> PERMISSION_DENIED.
4. Spoofed `ownerId` on `/complaints` create (`ownerId: "victim_uid"`) -> PERMISSION_DENIED.
5. Role escalation on `/users/{uid}` create (`role: "superadmin"`) -> PERMISSION_DENIED.
6. Ghost/shadow field injection on `/incidents/{id}` (`isVerified: true`) -> PERMISSION_DENIED.
7. Unverified email account (`email_verified: false`) attempting write -> PERMISSION_DENIED.
8. Oversized ID poisoning (2KB document ID) -> PERMISSION_DENIED.
9. Tampering with immutable `createdAt` or `ownerId` on `/complaints/{id}` update -> PERMISSION_DENIED.
10. Client-forged `updatedAt` timestamp not equal to `request.time` -> PERMISSION_DENIED.
11. Attempting to update or delete an immutable `/routingLogs/{logId}` audit record -> PERMISSION_DENIED.
12. Value-poisoning `/settings/{uid}` with `similarityThreshold: 99` or invalid `aiModel` -> PERMISSION_DENIED.
