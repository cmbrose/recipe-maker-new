import { InvalidJsonBodyError, readJsonBody } from '../api-request';
import { MAX_REQUEST_BODY_BYTES, RequestBodyTooLargeError } from '@/lib/security/body-limit';

it('parses JSON request bodies', async () => {
  const request = new Request('https://example.com', { method: 'POST', body: '{"name":"Soup"}' });
  await expect(readJsonBody(request)).resolves.toEqual({ name: 'Soup' });
});

it('reports malformed JSON', async () => {
  const request = new Request('https://example.com', { method: 'POST', body: '{' });
  await expect(readJsonBody(request)).rejects.toBeInstanceOf(InvalidJsonBodyError);
});

it('enforces the body limit before parsing', async () => {
  const request = new Request('https://example.com', {
    method: 'POST', body: 'x'.repeat(MAX_REQUEST_BODY_BYTES + 1),
  });
  await expect(readJsonBody(request)).rejects.toBeInstanceOf(RequestBodyTooLargeError);
});
