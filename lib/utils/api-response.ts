// API response utilities for Next.js API routes

import { NextResponse } from 'next/server';
import { z, core } from 'zod';
import { RequestBodyTooLargeError } from '@/lib/security/body-limit';
import { InvalidJsonBodyError } from './api-request';
import { DomainError } from '@/lib/domain/errors';

/**
 * Standard API error response
 */
export interface ApiError {
  error: string;
  message: string;
  code?: string;
  details?: unknown;
}

/**
 * Standard success response with data
 */
export interface ApiSuccess<T> {
  data: T;
}

/**
 * Create a success response
 */
export function successResponse<T>(data: T, status = 200) {
  return NextResponse.json({ data }, { status });
}

/**
 * Create an error response
 */
export function errorResponse(
  error: string,
  message: string,
  status = 400,
  details?: unknown
): NextResponse {
  const response: ApiError = { error, message };
  if (details) {
    response.details = details;
  }
  return NextResponse.json(response, { status });
}

export function bodyTooLargeResponse(error: RequestBodyTooLargeError): NextResponse {
  return errorResponse('Payload Too Large', error.message, 413);
}

export function rateLimitResponse(retryAfter: number): NextResponse {
  return NextResponse.json(
    { error: 'Too Many Requests', message: 'Rate limit exceeded' },
    { status: 429, headers: { 'Retry-After': String(retryAfter) } }
  );
}

/**
 * Handle validation errors from Zod
 */
export function validationErrorResponse(error: z.ZodError<unknown>): NextResponse {
  const errors = error.issues.map((err: core.$ZodIssue) => ({
    field: err.path.join('.'),
    message: err.message,
  }));

  return NextResponse.json({
    error: 'Validation Error',
    message: 'Invalid request data',
    code: 'validation_error',
    details: errors,
  }, { status: 400 });
}

/**
 * Handle not found errors
 */
export function notFoundResponse(resource: string, id?: string): NextResponse {
  const message = id
    ? `${resource} with id '${id}' not found`
    : `${resource} not found`;

  return NextResponse.json({
    error: 'Not Found',
    message,
    code: `${resource.toLowerCase()}_not_found`,
  }, { status: 404 });
}

export function domainErrorResponse(error: DomainError): NextResponse {
  const response: ApiError = {
    error: error.title,
    message: error.message,
    code: error.code,
  };
  if (error.details) response.details = error.details;
  return NextResponse.json(response, { status: error.status });
}

/**
 * Handle server errors
 */
export function serverErrorResponse(error: Error): NextResponse {
  console.error('Server error:', error);

  return errorResponse(
    'Internal Server Error',
    'An unexpected error occurred',
    500,
    process.env.NODE_ENV === 'development' ? error.message : undefined
  );
}

/**
 * Wrap an async API handler with error handling
 */
export function withErrorHandling<T extends unknown[]>(
  handler: (...args: T) => Promise<NextResponse>
) {
  return async (...args: T): Promise<NextResponse> => {
    try {
      return await handler(...args);
    } catch (error) {
      if (error instanceof RequestBodyTooLargeError) {
        return bodyTooLargeResponse(error);
      }
      if (error instanceof InvalidJsonBodyError) {
        return errorResponse('Invalid JSON', error.message, 400);
      }
      if (error instanceof z.ZodError) {
        return validationErrorResponse(error);
      }
      if (error instanceof DomainError) {
        return domainErrorResponse(error);
      }

      if (error instanceof Error) {
        return serverErrorResponse(error);
      }

      return serverErrorResponse(new Error('Unknown error occurred'));
    }
  };
}
