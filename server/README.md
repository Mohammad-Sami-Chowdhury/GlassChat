# GlassChat API

Requires Node.js 22+ and PostgreSQL (Neon supported).

## Setup

From repository root:

```bash
cp server/.env.example server/.env
npm --prefix server install
npm --prefix server run prisma:generate
npm --prefix server run db:migrate -- --name init
npm --prefix server run dev
```

Health check: `GET http://localhost:4000/health`.

## Authentication

Better Auth endpoints are mounted at `/api/auth/**`.

Implemented authentication features:

- Email/password sign-up and sign-in.
- Required email verification for password-based accounts.
- Verification email sent after sign-up and when an unverified user attempts sign-in.
- Password reset email with a one-hour token lifetime.
- Existing sessions are revoked after a successful password reset.
- Google OAuth sign-in when both Google OAuth environment variables are configured.

### SMTP configuration

Set these values in `server/.env` using credentials from your transactional email provider:

- `SMTP_HOST`: SMTP server hostname.
- `SMTP_PORT`: Usually 587 for STARTTLS or 465 for implicit TLS.
- `SMTP_SECURE`: `false` for port 587; `true` for port 465.
- `SMTP_USER` and `SMTP_PASS`: SMTP login credentials.
- `SMTP_FROM`: Optional verified sender address; defaults to `SMTP_USER`.

Email callbacks fail explicitly when SMTP is not configured, so configure and test SMTP before testing sign-up, verification, or password recovery. Never commit `server/.env`.

### Google OAuth configuration

Create a Google OAuth 2.0 Client ID of type **Web application**. Add the following Authorized redirect URI in Google Cloud Console:

```text
http://localhost:4000/api/auth/callback/google
```

For production, add:

```text
https://YOUR_API_DOMAIN/api/auth/callback/google
```

Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `server/.env`. Google sign-in is enabled only when both values are present. The configured Google provider requires Google's verified-email signal before creating a session.

The mobile app must call Better Auth's social sign-in flow and handle its redirect/deep-link return. Native Google sign-in using platform-specific ID tokens requires the corresponding Android/iOS client IDs and a compatible mobile auth client; those client IDs are not configured by this backend-only change.

### Password recovery client flow

1. Call Better Auth `requestPasswordReset` with the user's email and an allowed app reset deep link as `redirectTo`.
2. Read the `token` query parameter from the reset deep link.
3. Show a new-password form.
4. Submit `resetPassword({ token, newPassword })`.
5. Handle invalid or expired tokens with a clear retry message.

Use an app-owned HTTPS/deep-link URL for `redirectTo`; do not accept arbitrary redirect destinations from untrusted input.

## API

Protected REST base: `/api/v1`.

Routes: GET/PATCH `/me`; GET `/search?q=<term>&limit=15`; GET/POST `/conversations`; GET/POST `/conversations/:id/messages`; PATCH/DELETE `/messages/:messageId`; POST `/conversations/:id/leave`; GET/POST `/contacts`; DELETE `/contacts/:userId`; POST `/uploads/image`; POST `/video/token`.

Message edit/delete is sender-only. Conversation membership is checked before reading, editing, deleting, or leaving. User search requires at least two characters and returns only public profile fields (never email). A user can leave a conversation; a group with two or fewer members is deleted when a member leaves. Message deletion is currently hard-delete, not a tombstone.

Socket.IO events: authenticate with Better Auth session cookie; emit `conversation:join` with `{conversationId}`; emit `message:send` with `{conversationId,body,clientId?}`; emit `message:edit` with `{messageId,body}`; emit `message:delete` with `{messageId}`; receive `message:new`, `message:updated`, and `message:deleted`. All message mutations verify sender ownership and conversation membership.

## Remaining production work

This branch does not yet claim full production readiness. Delivery/read receipts need persisted receipt models and migrations; push notifications need APNs/FCM credentials and device registration; file attachments need a separate upload policy and malware/content scanning; Stream call-token issuance needs call/conversation authorization and mobile SDK integration; E2EE requires a reviewed client-side protocol, key lifecycle, and a coordinated schema/client migration. Rate limiting, automated integration tests, deployment workflows, monitoring, backups, and load/security testing are also still required. Existing message bodies are plaintext at rest: do not describe this version as end-to-end encrypted.

Socket.IO: authenticate with Better Auth session cookie; emit `conversation:join` with `{conversationId}`; emit `message:send` with `{conversationId,body,clientId?}`; receive `message:new`.

Startup fails fast if required environment values or the database are unavailable. Session checks are server-side. Conversation membership is checked before message access. Uploads are limited to 10 MB and image MIME types. Production deployment still requires rate limiting, abuse controls, account deletion, operational monitoring, and a reviewed end-to-end encryption protocol. Messages in this initial schema are stored as server-readable text; E2EE is not implemented.
