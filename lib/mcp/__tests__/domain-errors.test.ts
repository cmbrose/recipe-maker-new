import { DuplicateRecipeSourceError } from '@/lib/domain/errors';
import { domainErrorToMcpResult } from '../domain-errors';

it('maps structured domain failures to MCP tool errors', () => {
  const error = new DuplicateRecipeSourceError('a'.repeat(24));

  expect(domainErrorToMcpResult(error)).toEqual({
    content: [{
      type: 'text',
      text: JSON.stringify({
        error: error.message,
        code: error.code,
        details: error.details,
      }),
    }],
    isError: true,
  });
});

it('does not convert unexpected errors into successful tool results', () => {
  expect(domainErrorToMcpResult(new Error('database unavailable'))).toBeUndefined();
});
