# Quasar API gateway: checks Identity Platform sign-ins, fronts PostgREST, signs file links.
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.mjs intake.mjs announce-files.mjs live.mjs live.sql ./
ENV NODE_ENV=production
# run as the image's unprivileged user, not root
USER node
EXPOSE 8080
CMD ["node", "server.mjs"]
