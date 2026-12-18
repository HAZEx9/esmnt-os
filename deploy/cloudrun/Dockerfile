# Quasar on Cloud Run: a small nginx image holding the already-built app.
# Build the app first (cd app && npm ci && npm run build), then deploy with deploy.ps1,
# which copies app/dist next to this file and runs `gcloud run deploy --source`.

# Hash the built page's inline scripts into the Content-Security-Policy (csp.mjs).
FROM node:22-alpine AS headers
WORKDIR /w
COPY csp.mjs ./
COPY dist/index.html dist/index.html
RUN node csp.mjs dist security-headers.conf

# nginx-unprivileged: the same nginx, running as a non-root user (uid 101) on port 8080.
FROM nginxinc/nginx-unprivileged:1.27-alpine
USER root
# Serve the PWA manifest with its proper type.
RUN grep -q webmanifest /etc/nginx/mime.types || sed -i 's#^}#    application/manifest+json webmanifest;\n}#' /etc/nginx/mime.types
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=headers /w/security-headers.conf /etc/nginx/security-headers.conf
COPY dist/ /usr/share/nginx/html/
USER 101
EXPOSE 8080
