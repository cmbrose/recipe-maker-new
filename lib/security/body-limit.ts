export const MAX_REQUEST_BODY_BYTES = 1024 * 1024;

export class RequestBodyTooLargeError extends Error {
  constructor() {
    super('Request body exceeds the 1 MiB limit');
  }
}

export class InvalidJsonBodyError extends Error {}

/** Read the stream rather than trusting Content-Length, which may be absent or incorrect. */
export async function assertBodySize(request: Request): Promise<void> {
  const length = request.headers.get('content-length');
  if (length && /^\d+$/.test(length) && Number(length) > MAX_REQUEST_BODY_BYTES) {
    throw new RequestBodyTooLargeError();
  }
  if (!request.body) return;

  const reader = request.body.getReader();
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_REQUEST_BODY_BYTES) {
        void reader.cancel().catch((error) => console.error('Failed to cancel oversized request body:', error));
        throw new RequestBodyTooLargeError();
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export async function readJsonBody(request: Request): Promise<unknown> {
  await assertBodySize(request.clone());
  const text = await request.text();
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) throw new InvalidJsonBodyError('Request body must be valid JSON');
    throw error;
  }
}

export function bodyTooLargeResponse(): Response {
  return Response.json(
    { error: 'Payload Too Large', message: 'Request body exceeds the 1 MiB limit' },
    { status: 413 }
  );
}
