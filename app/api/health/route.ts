import { NextResponse } from 'next/server';

// Public endpoint: reports status only, details go to the logs
export async function GET() {
  try {
    const { getDb } = await import('@/lib/db/mongo');
    const db = await getDb();
    await db.command({ ping: 1 });

    return NextResponse.json({ status: 'healthy' });
  } catch (error) {
    console.error('[Health Check] Error:', error);
    return NextResponse.json({ status: 'error' }, { status: 500 });
  }
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
