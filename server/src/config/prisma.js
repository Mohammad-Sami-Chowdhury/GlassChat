import {PrismaClient} from "@prisma/client";import logger from "./logger.js";
const globalDb=globalThis;export const prisma=globalDb.__glasschatPrisma??new PrismaClient({log:["error"]});if(process.env.NODE_ENV!=="production")globalDb.__glasschatPrisma=prisma;
export async function connectDatabase(){await prisma.$connect();await prisma.$queryRaw`SELECT 1`;logger.info("Database connected")};export const disconnectDatabase=()=>prisma.$disconnect();
