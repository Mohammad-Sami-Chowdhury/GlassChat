# GlassChat API

Requires Node.js 22+ and PostgreSQL (Neon supported).

From repository root:
```bash
cp server/.env.example server/.env
npm --prefix server install
npm --prefix server run prisma:generate
npm --prefix server run db:migrate -- --name init
npm --prefix server run dev
```

Health check: `GET http://localhost:4000/health`.
Auth endpoints: `/api/auth/**`. Protected REST base: `/api/v1`.

Routes: GET/PATCH `/me`; GET/POST `/conversations`; GET/POST `/conversations/:id/messages`; GET/POST `/contacts`; DELETE `/contacts/:userId`; POST `/uploads/image`; POST `/video/token`.

Socket.IO: authenticate with Better Auth session cookie; emit `conversation:join` with `{conversationId}`; emit `message:send` with `{conversationId,body,clientId?}`; receive `message:new`.

Startup fails fast if required environment values or the database are unavailable. Session checks are server-side. Conversation membership is checked before message access. Uploads are limited to 10 MB and image MIME types. Production deployment still requires rate limiting, email verification, account recovery/deletion, abuse controls, operational monitoring, and a reviewed end-to-end encryption protocol. Messages in this initial schema are stored as server-readable text; E2EE is not implemented.

Mobile clients must integrate Better Auth's supported Expo client/cookie storage and forward session credentials to REST and Socket.IO. Verify the exact Better Auth and Expo package versions together before mobile integration.
