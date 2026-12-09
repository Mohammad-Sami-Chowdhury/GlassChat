# API contract

REST base: `/api/v1`. Auth: `/api/auth/**`. Protected routes require a valid Better Auth session.

| Method | Route | Purpose |
|---|---|---|
| GET | /health | Database-backed health check |
| GET/PATCH | /api/v1/me | Current profile / update profile |
| GET/POST | /api/v1/conversations | List / create conversations |
| GET/POST | /api/v1/conversations/:id/messages | Paginate / send messages |
| GET/POST | /api/v1/contacts | List / add contacts |
| DELETE | /api/v1/contacts/:userId | Remove contact |
| POST | /api/v1/uploads/image | Cloudinary image upload, multipart field `file` |
| POST | /api/v1/video/token | Short-lived Stream-compatible user JWT |

Success envelope: `{success:true,data:{...}}`. Error envelope: `{success:false,error:{code,message}}`.

Socket events: `conversation:join`, `message:send`, `message:new`. Server checks membership for every join/send.
