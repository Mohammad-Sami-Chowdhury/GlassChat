import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { requireAuth } from "../middleware/require-auth.js";
import { asyncHandler } from "../middleware/async-handler.js";
import { HttpError } from "../utils/http-error.js";

const r = Router();
r.use(requireAuth);

r.get("/me", asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { id: true, name: true, email: true, image: true, bio: true, username: true, createdAt: true },
  });
  if (!user) throw new HttpError(404, "User not found", "USER_NOT_FOUND");
  res.json({ success: true, data: { user } });
}));

r.patch("/me", asyncHandler(async (req, res) => {
  const data = z.object({
    name: z.string().trim().min(1).max(80).optional(),
    username: z.preprocess(value => value === "" ? null : value, z.union([z.string().trim().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/), z.null()])).optional(),
    bio: z.string().max(160).nullable().optional(),
    image: z.string().url().nullable().optional(),
  }).refine(x => Object.keys(x).length > 0).parse(req.body);
  const user = await prisma.user.update({
    where: { id: req.user.id },
    data,
    select: { id: true, name: true, email: true, image: true, bio: true, username: true },
  });
  res.json({ success: true, data: { user } });
}));

r.get("/search", asyncHandler(async (req, res) => {
  const { q, limit } = z.object({
    q: z.string().trim().min(2).max(40),
    limit: z.coerce.number().int().min(1).max(25).default(15),
  }).parse(req.query);
  const users = await prisma.user.findMany({
    where: {
      id: { not: req.user.id },
      OR: [
        { username: { contains: q, mode: "insensitive" } },
        { name: { contains: q, mode: "insensitive" } },
      ],
    },
    select: { id: true, name: true, username: true, image: true, bio: true },
    orderBy: { name: "asc" },
    take: limit,
  });
  res.json({ success: true, data: { users } });
}));

export default r;
