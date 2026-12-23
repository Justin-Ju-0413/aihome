import { NextResponse } from 'next/server';
import { RecommendationEngine } from '@/lib/recommendations/engine';
import type { RecommendationContext } from '@/lib/recommendations/types';

export async function POST(request: Request) {
  try {
    const context: RecommendationContext = await request.json();
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '5', 10);

    const recommendations = await RecommendationEngine.getRecommendations(context, limit);

    return NextResponse.json({ recommendations });
  } catch (error) {
    console.error('Recommendations API error:', error);
    return NextResponse.json(
      { error: 'Failed to generate recommendations' },
      { status: 500 }
    );
  }
}

// GET for quick recommendations without context
export async function GET() {
  try {
    // Default context (no specific context)
    const recommendations = await RecommendationEngine.getRecommendations({});

    return NextResponse.json({ recommendations });
  } catch (error) {
    console.error('Recommendations API error:', error);
    return NextResponse.json(
      { error: 'Failed to generate recommendations' },
      { status: 500 }
    );
  }
}
