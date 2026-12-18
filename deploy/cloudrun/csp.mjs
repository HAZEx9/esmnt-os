// Quasar · writes the web app's security headers for nginx, at image build time.
// The Content-Security-Policy allows scripts only from the app itself plus the exact inline
// scripts in the built index.html (by their sha256), so injected script cannot run.
// Usage: node csp.mjs <dist dir> <out file>. API_ORIGIN overrides where the API lives.
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

const [dist = 'dist', out = 'security-headers.conf'] = process.argv.slice(2)
const html = readFileSync(join(dist, 'index.html'), 'utf8')
const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)]
  /* the browser hashes the script as parsed, and HTML parsing turns CRLF into LF */
  .map(m => `'sha256-${createHash('sha256').update(m[1].replace(/\r\n?/g, '\n'), 'utf8').digest('base64')}'`)

const API = (process.env.API_ORIGIN || 'https://quasar-api-924179754878.us-central1.run.app').replace(/\/$/, '')
const GCS = 'https://storage.googleapis.com'       // signed links: uploads, CVs, photos, recordings
const GIFS = 'https://*.giphy.com https://*.tenor.com'   // GIFs in chat (compose.tsx); other hosts stay blocked
const csp = [
  "default-src 'self'",
  `script-src 'self' ${hashes.join(' ')}`.trim(),
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",   // React style={} attributes
  "font-src 'self' https://fonts.gstatic.com data:",
  `img-src 'self' data: blob: ${GCS} ${GIFS}`,
  `media-src 'self' blob: ${GCS}`,
  `frame-src ${GCS}`,                                // the resume preview
  `connect-src 'self' ${API} https://identitytoolkit.googleapis.com https://securetoken.googleapis.com ${GCS}`,
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  'upgrade-insecure-requests',
].join('; ')

const headers = {
  'Content-Security-Policy': csp,
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), geolocation=(), payment=(), usb=(), microphone=(self)',
  'Cross-Origin-Opener-Policy': 'same-origin',
}
writeFileSync(out, Object.entries(headers).map(([k, v]) => `add_header ${k} "${v}" always;`).join('\n') + '\n')
console.log(`wrote ${out} with ${hashes.length} inline script hash(es)`)
