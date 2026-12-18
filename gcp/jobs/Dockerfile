# Quasar scheduled jobs. Runs one script and exits.
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY retention.mjs ./
USER node
CMD ["node", "retention.mjs"]
