import { NextResponse } from 'next/server';
import {
  AGENT_TEMPLATES,
  CATEGORIES,
  getTemplatesByCategory,
  searchTemplates,
  getTemplateById,
  getPopularTemplates,
  getTopRatedTemplates
} from '@/lib/marketplace';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get('action');
  const category = searchParams.get('category');
  const query = searchParams.get('q');
  const id = searchParams.get('id');
  const limit = parseInt(searchParams.get('limit') || '10');

  try {
    // Get template by ID
    if (action === 'get' && id) {
      const template = getTemplateById(id);
      if (!template) {
        return NextResponse.json(
          { error: 'Template not found' },
          { status: 404 }
        );
      }
      return NextResponse.json(template);
    }

    // Get categories
    if (action === 'categories') {
      const categoriesWithCount = CATEGORIES.map(cat => ({
        ...cat,
        count: getTemplatesByCategory(cat.id).length
      }));
      return NextResponse.json(categoriesWithCount);
    }

    // Get popular templates
    if (action === 'popular') {
      const popular = getPopularTemplates(limit);
      return NextResponse.json(popular);
    }

    // Get top rated templates
    if (action === 'top-rated') {
      const topRated = getTopRatedTemplates(limit);
      return NextResponse.json(topRated);
    }

    // Search templates
    if (query) {
      const results = searchTemplates(query);
      return NextResponse.json(results);
    }

    // Filter by category
    if (category) {
      const templates = getTemplatesByCategory(category);
      return NextResponse.json(templates);
    }

    // Get all templates
    return NextResponse.json(AGENT_TEMPLATES);
  } catch (error) {
    console.error('Marketplace API error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// Import template to workspace
export async function POST(request: Request) {
  try {
    const { templateId, targetPath } = await request.json();

    if (!templateId) {
      return NextResponse.json(
        { error: 'Template ID is required' },
        { status: 400 }
      );
    }

    const template = getTemplateById(templateId);
    if (!template) {
      return NextResponse.json(
        { error: 'Template not found' },
        { status: 404 }
      );
    }

    // Return template content for client to write to file
    // The actual file writing will be handled by the existing /api/files endpoint
    return NextResponse.json({
      success: true,
      template: {
        id: template.id,
        name: template.name,
        type: template.type,
        content: template.content,
        fileName: template.type === 'agent' ? 'AGENTS.md' : 'SKILL.md',
        suggestedPath: targetPath || `marketplace-imports/${template.id}`
      }
    });
  } catch (error) {
    console.error('Template import error:', error);
    return NextResponse.json(
      { error: 'Failed to import template' },
      { status: 500 }
    );
  }
}
