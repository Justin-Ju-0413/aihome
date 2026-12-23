import { NextResponse } from 'next/server';
import { getIntegrationManager } from '@/lib/integrations';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get('action');
  const source = searchParams.get('source');

  const manager = getIntegrationManager();

  try {
    // Get status of all integrations
    if (action === 'status') {
      const status = await manager.getStatus();
      return NextResponse.json(status);
    }

    // Get all agents from all sources
    if (action === 'all') {
      const agents = await manager.getAllAgents();
      return NextResponse.json({ agents });
    }

    // Scan specific source
    if (source) {
      const result = await manager.scanSource(source);
      return NextResponse.json(result);
    }

    // Scan all sources
    const results = await manager.scanAll();
    return NextResponse.json({ results });
  } catch (error) {
    console.error('Integration API error:', error);
    return NextResponse.json(
      { error: 'Failed to scan integrations' },
      { status: 500 }
    );
  }
}

// Clear cache
export async function POST(request: Request) {
  try {
    const { source } = await request.json();
    const manager = getIntegrationManager();
    manager.clearCache(source);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Clear cache error:', error);
    return NextResponse.json(
      { error: 'Failed to clear cache' },
      { status: 500 }
    );
  }
}
