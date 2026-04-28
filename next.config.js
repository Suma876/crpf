// next.config.js — CRPF TEAP Security Configuration

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // ─── Security Headers ──────────────────────────────────────────
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          // Prevent embedding in iframes (clickjacking)
          { key: 'X-Frame-Options', value: 'DENY' },
          // Strict Content Security Policy — no external scripts/styles
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-eval'",  // Next.js requires unsafe-eval in dev
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data:",
              "connect-src 'self'",                // API calls only to same origin
              "font-src 'self'",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
            ].join('; '),
          },
          // Prevent MIME type sniffing
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // Referrer policy — no info leakage
          { key: 'Referrer-Policy', value: 'no-referrer' },
          // Permissions policy — disable browser features
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
          },
          // HSTS — enforce HTTPS for 1 year
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains; preload',
          },
          // Remove server info
          { key: 'X-Powered-By', value: '' },
        ],
      },
    ];
  },

  // ─── API Proxy — Route /api calls to Django backend ─────────────
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: `${process.env.BACKEND_URL || 'http://localhost:8000'}/api/v1/:path*`,
      },
      {
        source: '/api/auth/:path*',
        destination: `${process.env.BACKEND_URL || 'http://localhost:8000'}/api/auth/:path*`,
      },
      {
        source: '/graphql',
        destination: `${process.env.BACKEND_URL || 'http://localhost:8000'}/graphql`,
      },
    ];
  },

  // ─── Environment variables exposed to browser ────────────────────
  env: {
    NEXT_PUBLIC_APP_VERSION: '1.0.0',
    NEXT_PUBLIC_APP_NAME: 'CRPF TEAP',
  },
};

module.exports = nextConfig;
