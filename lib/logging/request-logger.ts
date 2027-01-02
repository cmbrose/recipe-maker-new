// Writes one JSON line per HTTP request to stdout (collected by Log Analytics).
// Query strings are logged, but never headers, cookies or bodies.

import { randomUUID } from 'node:crypto';
import { subscribe } from 'node:diagnostics_channel';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { clientIp } from '@/lib/security/client';
import { sessionEmail } from '@/lib/security/session';

// Query strings can carry OAuth credentials and privately shared URLs
const SENSITIVE_PARAMS = /([?&](?:code|state|token|access_token|refresh_token|id_token|code_verifier|client_secret|url|callbackUrl)=)[^&]*/gi;

export function redactUrl(url: string): string {
  return url.replace(SENSITIVE_PARAMS, '$1[redacted]').slice(0, 500);
}

export function startRequestLogging() {
  subscribe('http.server.request.start', (message) => {
    const { request, response } = message as {
      request: IncomingMessage;
      response: ServerResponse;
    };
    const start = performance.now();
    const id = randomUUID();
    if (!response.headersSent) response.setHeader('X-Request-Id', id);

    response.once('close', async () => {
      const path = request.url ?? '';
      if (path.startsWith('/_next/static')) return;

      const durationMs = Math.round(performance.now() - start);
      const { headers } = request;
      const logEntry = {
        type: 'request',
        id,
        method: request.method,
        path: redactUrl(path),
        status: response.statusCode,
        aborted: !response.writableFinished,
        durationMs,
        ip: clientIp(headers['x-forwarded-for'] as string | undefined),
        userAgent: headers['user-agent']?.slice(0, 300),
        user: await sessionEmail(headers.cookie),
      };
      process.stdout.write(`${JSON.stringify(logEntry)}\n`);
    });
  });
}
