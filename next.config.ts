import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone',

  images: {
    unoptimized: true,
  },

  transpilePackages: [
    'boolbase',
    'cheerio',
    'cheerio-select',
    'css-select',
    'css-what',
    'domelementtype',
    'domhandler',
    'dom-serializer',
    'domutils',
    'entities',
    'htmlparser2',
    'parse5',
    'parse5-htmlparser2-tree-adapter',
    'parse5-parser-stream',
    'nth-check',
  ],

  // Optimize bundle size
  experimental: {
    serverMinification: true,
    proxyClientMaxBodySize: 1048577,
  },

  poweredByHeader: false,

  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive, nosnippet, noimageindex' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
          {
            key: 'Content-Security-Policy',
            value: "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data: https:; connect-src 'self' https: wss:; frame-src 'self' https:; form-action 'self' https:",
          },
        ],
      },
    ];
  },

  // Keep OpenTelemetry external to avoid bundling issues
  serverExternalPackages: [
    '@azure/monitor-opentelemetry',
  ],
};

export default nextConfig;
