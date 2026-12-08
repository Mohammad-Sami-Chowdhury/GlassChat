# Security baseline

- Keep credentials in server/.env; never commit secrets.
- Use HTTPS and exact trusted origins in production.
- Better Auth handles password hashing and sessions.
- Derive the current user only from the verified session.
- Check conversation membership before reading/writing messages or joining rooms.
- Restrict image uploads by MIME and size; keep Cloudinary credentials server-side.
- Redact cookies, authorization headers, passwords and tokens from logs.
- Current message storage is plaintext at the application layer. End-to-end encryption is NOT implemented.
- Before public launch add rate limiting, email verification, account recovery/deletion, abuse reporting, audit/monitoring, and a reviewed E2EE protocol. Do not implement custom cryptography.
