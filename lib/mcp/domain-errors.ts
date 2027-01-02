import { DomainError } from '@/lib/domain/errors';
import type { MCPToolResult } from './types';

export function domainErrorToMcpResult(error: DomainError): MCPToolResult;
export function domainErrorToMcpResult(error: unknown): MCPToolResult | undefined;
export function domainErrorToMcpResult(error: unknown): MCPToolResult | undefined {
  if (!(error instanceof DomainError)) return undefined;
  return {
    content: [{
      type: 'text',
      text: JSON.stringify({
        error: error.message,
        code: error.code,
        ...(error.details ? { details: error.details } : {}),
      }),
    }],
    isError: true,
  };
}
