# GlassChat production-readiness plan

This document records what the current backend branch implements and what still requires provider credentials, mobile code, migrations, or operational setup. Do not describe the app as production-ready until the acceptance checklist is complete.

## Implemented in this branch

- PostgreSQL models for per-message delivery/read receipts, push devices, attachment metadata, call sessions, and per-device public key bundles.
- Authenticated receipt endpoints:
  - `PUT /api/v1/messages/:messageId/delivered`
  - `PUT /api/v1/messages/:messageId/read`
  - `PUT /api/v1/conversations/:conversationId/read`
- Authenticated push-device registration/list/disable:
  - `POST /api/v1/push-devices`
  - `GET /api/v1/push-devices`
  - `DELETE /api/v1/push-devices/:id`
- Device public-key bundle registration and lookup:
  - `PUT /api/v1/key-bundles/me`
  - `GET /api/v1/key-bundles/:userId/:deviceId`
- Attachment upload route checks conversation membership, enforces an allowlist and 15 MiB limit, requires a scanner gateway to approve the raw bytes, then stores in Cloudinary.
- Stream Video token endpoint now requires conversation membership and limits the token to the call CID associated with that conversation.
- Upstash Redis sliding-window API rate limiter. In production, missing Redis configuration fails closed with 503.
- Health and readiness endpoints, structured request logging, Dockerfile, and CI workflow.

## External services and required configuration

### Redis rate limiting
Create an Upstash Redis database and configure:
- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`
- `API_RATE_LIMIT` (default 120 requests/IP/minute)

The current limiter applies to REST routes under `API_BASE_PATH`. Authentication endpoints mounted at `/api/auth` and Socket.IO event handlers need their own rate-limit policies before public launch.

### Push notifications
The device registry accepts APNs and FCM native device tokens. A push service now fans out generic new-message notifications through APNs and FCM after REST or Socket.IO message creation. Invalid provider tokens are disabled. Delivery is best-effort and currently has no durable queue/outbox, retry schedule, or dead-letter handling. To complete resilient delivery:
1. Configure APNs key/team/topic and FCM service-account JSON in the hosting secret manager.
2. Add native APNs/FCM token registration and notification deep-link handling to the iOS/Android clients.
3. Add a durable queue/outbox with retry, dead-letter handling, delivery metrics, and per-user notification preferences.
4. Test invalid-token cleanup and provider sandbox/production credentials.
5. Never include message bodies or sensitive content in lock-screen notifications by default.

### Attachments and malware scanning
Set `FILE_SCAN_URL` and `FILE_SCAN_TOKEN` to a private ClamAV-backed scanning gateway. The gateway contract is a POST containing raw file bytes, with the original MIME type in `Content-Type`, and a JSON response `{"clean":true}` only after a successful scan. The API fails closed when the scanner is missing, unavailable, or does not return an explicit clean result. Keep the scanner private; do not expose it publicly. The current implementation stores accepted files in Cloudinary using authenticated delivery and returns a short-lived, membership-checked private download URL. Add retention/deletion policies, quotas, and provider-side content-disposition controls before broad release.

### Stream Video
Configure `STREAM_API_KEY` and `STREAM_API_SECRET`. The backend issues short-lived, conversation-scoped call tokens. The mobile clients still need the Stream Video SDK, call UI, incoming-call handling, and lifecycle events to update `CallSession` status. Verify the Stream token claims and permissions in a staging Stream project before launch.

## End-to-end encryption status

**E2EE is not enabled by this branch.** The key-bundle API stores public identity keys, signed prekeys, and one-time public prekeys only. It does not encrypt messages, verify fingerprints, implement ratchets, or protect existing plaintext message bodies.

Use a maintained, independently reviewed Signal Protocol implementation for each supported client platform; do not write cryptographic primitives or a custom ratchet. Before enabling E2EE:
- Confirm library/platform support and maintenance status.
- Implement device identity creation and secure private-key storage using iOS Keychain / Android Keystore.
- Verify signed prekeys and device fingerprints.
- Implement one-time prekey consumption, replenishment, rotation, revocation, and multi-device sessions.
- Encrypt attachment contents on-device before upload.
- Change message storage/API to ciphertext-only payloads and versioned envelopes.
- Define account recovery and lost-device behavior.
- Add protocol test vectors, interoperability tests, and independent security review.

Until all of the above is complete, message bodies remain plaintext at rest and the app must not claim E2EE.

## Database migration warning

The original initial Prisma migration currently exists in the developer's local working tree according to the project handoff, but it was not present in the repository branch when this work was inspected. Preserve the existing local `server/prisma/migrations/` directory and `server/prisma/full-schema.sql`; do not delete or regenerate it. Before deploying this schema:
1. Commit the original init migration to the branch.
2. Generate a new additive migration for the models in the updated schema using `npx prisma migrate dev --name production_readiness` against a disposable development database.
3. Review the SQL and run `npx prisma migrate deploy` against staging.
4. Verify rollback/recovery procedures and backup restore before production.

Do not run `prisma db push` against production.

## Tests and deployment acceptance

The current CI workflow runs Prisma validation/generation, syntax checks, and receipt-route tests. This is a starting gate, not a complete integration/security suite. Add real PostgreSQL integration tests, auth/session tests, Socket.IO authorization/rate-limit tests, attachment scanner failure tests, push provider contract tests, and E2EE interoperability tests.

Production deployment is intentionally not triggered by this branch. Before deployment:
- Set all secrets in the hosting platform's secret manager.
- Deploy API and Socket.IO behind HTTPS with WebSocket support.
- Configure exact CORS origins and Better Auth public URL.
- Apply reviewed migrations to staging, then production.
- Configure database automated backups and point-in-time recovery; periodically test restoring to a separate database.
- Configure log retention, error alerting, uptime checks for `/health/ready`, and provider quota alerts.
- Use rolling deploys and graceful shutdown; never expose database, scanner, Redis, or signing secrets in client builds.
