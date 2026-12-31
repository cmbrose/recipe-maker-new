import { NextResponse } from 'next/server';
import { isSqlBackend } from '@/lib/db/backend';
import { GET as checkHealth } from '../health/route';

export async function GET() {
  try {
    if (isSqlBackend()) return NextResponse.json({ status: 'healthy' });
    return await checkHealth();
  } catch (error) {
    console.error('[Liveness Check] Error:', error);
    return NextResponse.json({ status: 'error' }, { status: 500 });
  }
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
