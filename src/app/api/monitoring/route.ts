import { NextResponse } from 'next/server';
import { MonitoringCollector } from '@/lib/monitoring/collector';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get('action');
  const agentId = searchParams.get('agentId');

  try {
    switch (action) {
      case 'health':
        const health = MonitoringCollector.getSystemHealth();
        return NextResponse.json(health);

      case 'metrics':
        const metrics = MonitoringCollector.getAgentMetrics(agentId || undefined);
        return NextResponse.json({ metrics });

      case 'stats':
        const period = (searchParams.get('period') || 'hour') as 'hour' | 'day' | 'week';
        const stats = MonitoringCollector.aggregateUsageStats(period);
        return NextResponse.json({ stats });

      default:
        // Default: return overview
        const overview = {
          health: MonitoringCollector.getSystemHealth(),
          topAgents: MonitoringCollector.getAgentMetrics().slice(0, 10),
          recentStats: MonitoringCollector.aggregateUsageStats('hour'),
        };
        return NextResponse.json(overview);
    }
  } catch (error) {
    console.error('Monitoring API error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch monitoring data' },
      { status: 500 }
    );
  }
}

// Record invocation (for internal use)
export async function POST(request: Request) {
  try {
    const { action, ...data } = await request.json();

    switch (action) {
      case 'start':
        const id = MonitoringCollector.startInvocation(data);
        return NextResponse.json({ id });

      case 'end':
        MonitoringCollector.endInvocation(data.id, data.success, data.error);
        return NextResponse.json({ success: true });

      default:
        return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }
  } catch (error) {
    console.error('Monitoring POST error:', error);
    return NextResponse.json(
      { error: 'Failed to record monitoring data' },
      { status: 500 }
    );
  }
}
