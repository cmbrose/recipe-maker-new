import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { isSqlBackend } from '@/lib/db/backend';
import { GET as checkHealth } from '../health/route';

export async function GET(request: NextRequest) {
  try {
    if (!isSqlBackend()) return await checkHealth();

    const expected = process.env.SQL_HEALTH_PROBE_TOKEN;
    if (!expected || !/^[A-Za-z0-9_-]{43,128}$/.test(expected)) {
      console.error('[Readiness Check] SQL probe token is not configured');
      return NextResponse.json({ status: 'error' }, { status: 503 });
    }
    const authorization = request.headers.get('authorization') || '';
    const supplied = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    const expectedBytes = Buffer.from(expected);
    const suppliedBytes = Buffer.from(supplied);
    if (suppliedBytes.length !== expectedBytes.length || !timingSafeEqual(suppliedBytes, expectedBytes)) {
      return NextResponse.json({ status: 'error' }, { status: 401 });
    }

    const { checkSqlHealth } = await import('@/lib/db/sql-store');
    await checkSqlHealth();
    return NextResponse.json({ status: 'healthy' });
  } catch (error) {
    console.error('[Readiness Check] Error:', error);
    return NextResponse.json({ status: 'error' }, { status: 500 });
  }
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
