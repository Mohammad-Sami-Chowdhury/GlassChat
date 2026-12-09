FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm install
COPY prisma ./prisma
RUN npx prisma generate && npm prune --omit=dev
COPY src ./src
EXPOSE 4000
CMD ["node", "src/index.js"]
