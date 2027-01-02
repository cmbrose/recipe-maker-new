/**
 * MCP (Model Context Protocol) Type Definitions
 */

import { z } from 'zod';
import type { CallToolResult, JSONRPCRequest, JSONRPCResponse, ToolAnnotations } from '@modelcontextprotocol/server';

// MCP Protocol Types
export type MCPRequest = JSONRPCRequest;
export type MCPResponse = JSONRPCResponse;
export type MCPToolResult = Omit<CallToolResult, 'content'> & {
  content: Extract<CallToolResult['content'][number], { type: 'text' }>[];
};

export interface MCPTool<TSchema extends z.ZodType> {
  name: string;
  description: string;
  annotations?: ToolAnnotations;
  inputSchema: TSchema;
  handler: (args: z.infer<TSchema>) => Promise<MCPToolResult>;
}
