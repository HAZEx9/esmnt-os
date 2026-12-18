# Quasar malware scanner: ClamAV behind a small Node handler on Cloud Run.
# Every new file in the files bucket arrives as an Eventarc event; the file is scanned,
# marked clean, or moved to the quarantine bucket. The virus definitions are baked in at build
# time (fast, rate-limit-free cold starts) and refreshed on a schedule through POST /refresh.
FROM node:22-bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends clamav clamav-daemon clamdscan clamav-freshclam ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && mkdir -p /run/clamav && chown clamav:clamav /run/clamav /var/lib/clamav
COPY clamd.conf /etc/clamav/clamd.conf
COPY freshclam.conf /etc/clamav/freshclam.conf
RUN freshclam --config-file=/etc/clamav/freshclam.conf --foreground --stdout && chown -R clamav:clamav /var/lib/clamav
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.mjs ./
ENV NODE_ENV=production
# clamav is the package's own unprivileged user
USER clamav
EXPOSE 8080
CMD ["node", "server.mjs"]
