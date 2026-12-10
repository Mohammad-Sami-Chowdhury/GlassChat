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
- GET `/video/user-token`
- POST `/video/calls/:sessionId/token`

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
- GetStream call credentials, dashboard call-type permissions, webhook delivery, and real-device call testing must be configured before production.
- E2EE requires a reviewed client-side protocol, key lifecycle, and a coordinated schema/client migration.
- Rate limiting, abuse controls, account deletion, automated integration tests, deployment workflows, monitoring, backups, and load/security testing are still required.

Existing message bodies are plaintext at rest and server-readable. Do not describe this version as end-to-end encrypted.

## GetStream Video calling setup

GlassChat uses GetStream Video for one-to-one audio/video media, ringing, and call state. Socket.IO remains responsible for GlassChat chat presence and the app's incoming-call UI events; message delivery, typing, receipts, and conversation history are unchanged.

Configure these backend environment variables in your server environment (never expose the API secret to the browser):

```env
STREAM_API_KEY=your_stream_video_api_key
STREAM_API_SECRET=your_stream_video_api_secret
```

The API key and secret are available in the GetStream dashboard. Apply the new database migration and regenerate Prisma after pulling:

```bash
cd server
npm install
npx prisma migrate deploy
npx prisma generate
```

Install/update the client SDK dependencies from the client directory:

```bash
cd client
npm install
```

Camera and microphone access requires a secure context (HTTPS, or localhost during development) and user permission. The current client is a Next.js web app; it uses Stream's web SDK in supported browsers/WebViews and is not a native Android/iOS application. Background behavior and picture-in-picture depend on browser and device support and must be verified on target devices. In the Stream dashboard, configure the `default` and `audio_call` call types so the regular `user` role cannot join calls directly and the `call_member` role has the required join, publish-audio, publish-video, and end-call capabilities. The backend adds only the two authenticated conversation participants as `call_member`s. Test with two separate authenticated users before production.
