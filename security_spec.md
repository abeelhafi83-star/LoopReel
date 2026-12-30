# LoopReel Studio — Firestore Security Specification

## 1. Data Invariants
1. **Strict Owner Isolation (PII Protection):** `users/{userId}` contains subscriber email PII, plan tier, and credit counters. Only the authenticated, email-verified owner (`request.auth.uid == userId`) may read or modify their own profile; listing `/users` is strictly forbidden.
2. **Channel Ownership & Parent Existence:** Every `AutopilotChannel` under `users/{userId}/channels/{channelId}` must have `ownerId == userId == request.auth.uid`, valid bounded arrays (`platforms <= 4`, `recentTopics <= 25`), valid `postTimeUtc` format, and an existing parent `users/{userId}` document on create.
3. **Run Master Gate & Terminal State Lock:** Every `AutopilotRun` under `users/{userId}/channels/{channelId}/runs/{runId}` must pass a `get()` Master Gate confirming the parent channel exists and belongs to `request.auth.uid`. Once an episode reaches a terminal status (`published` or `failed`), no subsequent updates are allowed.
4. **Temporal & Schema Integrity:** `createdAt` must equal `request.time` on create and remain immutable forever; `updatedAt` must equal `request.time` on both create and update. Shadow fields and oversized strings are rejected by `hasOnly` and `.size()` checks.
5. **Owner-Only Activity Analytics & Admin Isolation:** `activityEvents/{eventId}` is strictly append-only (`create` validates bounded schema, `createdAt == request.time`, and non-spoofed `actorUid`). Reading, listing, or deleting `activityEvents`, and listing `/users`, is strictly restricted to `isAdmin()` (requiring `request.auth.token.email_verified == true` and bootstrapped owner email or `/admins/{uid}` document).
6. **Owner-Only AI Cost Tracking Isolation:** `aiUsageEvents/{eventId}` and `exportedVideoCosts/{exportId}` are strictly append-only and readable/deletable exclusively by `isAdmin()`. Normal users and unauthenticated clients can never `get`, `list`, `update`, or `delete` usage/cost records, and `create` enforces `hasOnly(...)`, numeric bounds, non-spoofed `userId`, and `createdAt == request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Profile Read:** Unauthenticated `get` on `/users/u1` -> `PERMISSION_DENIED`.
2. **Cross-User PII Leak:** User `u2` reads `/users/u1` -> `PERMISSION_DENIED`.
3. **Blanket User Enumeration (Non-Admin):** Regular user `u1` executes `list` on `/users` -> `PERMISSION_DENIED`.
4. **Unverified Email Write:** Authenticated user with `email_verified: false` creates `/users/u1` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection on Profile Create:** User `u1` creates `/users/u1` with extra ghost field `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Client Timestamp Forgery:** User `u1` creates `/users/u1/channels/ch1` with backdated `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
7. **ID Poisoning:** User `u1` creates `/users/u1/channels/../../bad$id` -> `PERMISSION_DENIED`.
8. **Identity Spoofing on Channel Create:** User `u1` creates `/users/u1/channels/ch1` with `ownerId: "u2"` -> `PERMISSION_DENIED`.
9. **Unbounded Array / Denial-of-Wallet:** User `u1` writes 30 items into `recentTopics` (exceeds max 25) or 8 items into `platforms` (exceeds max 4) -> `PERMISSION_DENIED`.
10. **Immutable Field Mutation:** User `u1` updates `/users/u1/channels/ch1` attempting to mutate `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
11. **Orphaned Run Write (Master Gate Bypass):** User `u1` creates `/users/u1/channels/nonexistent/runs/r1` -> `PERMISSION_DENIED`.
12. **Terminal State Violation:** User `u1` attempts to update an `AutopilotRun` whose `existing().status == "published"` back to `"awaiting_approval"` -> `PERMISSION_DENIED`.
13. **Admin Email Spoofing (Unverified):** User with `email: "abeelhafi83@gmail.com"` and `email_verified: false` lists `/activityEvents` or `/users` -> `PERMISSION_DENIED`.
14. **Non-Admin Telemetry Scraping:** Regular verified user `u2` lists `/activityEvents` -> `PERMISSION_DENIED`.
15. **Activity Event Actor Spoofing:** Anonymous or user `u2` creates `/activityEvents/ev1` with `actorUid: "u1"` -> `PERMISSION_DENIED`.
16. **Activity Event Shadow Field / Mutation:** Any user attempts `update` on `/activityEvents/ev1` or injects extra fields on `create` -> `PERMISSION_DENIED`.
17. **Non-Admin AI Cost Read:** Regular verified user `u2` executes `list` or `get` on `/aiUsageEvents` or `/exportedVideoCosts` -> `PERMISSION_DENIED`.
18. **AI Usage User Spoofing:** Anonymous or user `u2` creates `/aiUsageEvents/u1` with `userId: "owner"` or `userId: "u1"` -> `PERMISSION_DENIED`.
19. **AI Usage Mutation Attempt:** Any user attempts `update` on `/aiUsageEvents/u1` or `/exportedVideoCosts/ex1` -> `PERMISSION_DENIED`.
20. **Negative or Unbounded Cost Poisoning:** Client writes `estimatedCostUsd: -5` or `totalCostUsd: 999999` -> `PERMISSION_DENIED`.
