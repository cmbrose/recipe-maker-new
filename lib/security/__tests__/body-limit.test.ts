import { assertBodySize, MAX_REQUEST_BODY_BYTES, RequestBodyTooLargeError } from '../body-limit';

function streamedRequest(chunks: number[]): Request {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const size of chunks) controller.enqueue(new Uint8Array(size));
      controller.close();
    },
  });
  return new Request('https://example.com/api/recipes', {
    method: 'POST', body, duplex: 'half',
  } as RequestInit & { duplex: 'half' });
}

it('counts streamed bytes even without Content-Length and enforces the exact boundary', async () => {
  await expect(assertBodySize(streamedRequest([MAX_REQUEST_BODY_BYTES - 1, 1]))).resolves.toBeUndefined();
  await expect(assertBodySize(streamedRequest([MAX_REQUEST_BODY_BYTES, 1]))).rejects.toBeInstanceOf(RequestBodyTooLargeError);
  await expect(assertBodySize(new Request('https://example.com', {
    method: 'POST', headers: { 'content-length': String(MAX_REQUEST_BODY_BYTES + 1) }, body: 'x',
  }))).rejects.toBeInstanceOf(RequestBodyTooLargeError);
});
