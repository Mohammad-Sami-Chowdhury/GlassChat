## API

Protected REST base: `/api/v1`.

Routes:

- GET/PATCH `/me`
- GET `/search?q=<term>&limit=15`
- GET/POST `/conversations`
- GET/POST `/conversations/:id/messages`
- PATCH/DELETE `/messages/:messageId`
- POST `/conversations/:id/leave`
- GET/POST `/contacts`
- DELETE `/contacts/:userId`
- POST `/uploads/image`
- POST `/video/token`

Message edit/delete is sender-only. Conversation membership is checked before reading, editing, deleting, or leaving. User search requires at least two characters and returns only public profile fields (never email).

A user can leave a conversation; a group with two or fewer members is deleted when a member leaves. Message deletion is currently hard-delete, not a tombstone.

### Socket.IO

Authenticate with Better Auth session cookie.

Client events:
- `conversation:join` with `{conversationId}`
- `message:send` with `{conversationId,body,clientId?}`
- `message:edit` with `{messageId,body}`
- `message:delete` with `{messageId}`

Server events:
- `message:new`
- `message:updated`
- `message:deleted`

All message mutations verify sender ownership and conversation membership.

### Runtime and security

Startup fails fast if required environment values or the database are unavailable. Session checks are server-side. Uploads are limited to 10 MB and image MIME types.

## Remaining production work

This branch does not yet claim full production readiness.

- Delivery/read receipts need persisted receipt models and migrations.
- Push notifications need APNs/FCM credentials and device registration.
- File attachments need a separate upload policy and malware/content scanning.
- Stream call-token issuance needs call/conversation authorization and mobile SDK integration.
- E2EE requires a reviewed client-side protocol, key lifecycle, and a coordinated schema/client migration.
- Rate limiting, abuse controls, account deletion, automated integration tests, deployment workflows, monitoring, backups, and load/security testing are still required.

Existing message bodies are plaintext at rest and server-readable. Do not describe this version as end-to-end encrypted.

## ZEGOCLOUD calling setup

GlassChat uses the ZEGOCLOUD Web UIKit for one-to-one audio/video media and the authenticated Socket.IO connection for call invitations and lifecycle events.

Configure these backend environment variables (never expose the ServerSecret to the client):

```env
ZEGO_APP_ID=your_numeric_app_id
ZEGO_SERVER_SECRET=your_32_byte_server_secret
```

Apply the database migration and regenerate Prisma after pulling:

```bash
npx prisma migrate deploy
npx prisma generate
```

The browser loads the ZEGOCLOUD UIKit from its official package CDN. Camera and microphone access requires a secure context (HTTPS, or localhost during development) and user permission. The web client is intended for supported desktop and mobile browsers; it is not a native Android/iOS SDK integration. Incoming push alerts are sent to devices already registered through the configured FCM/APNs providers.
