import { NextRequest, NextResponse } from 'next/server';
import { requireConsoleOrigin } from '@/lib/fv/workspace';
import { assertWritable } from '@/lib/readonly';
import { handleRouteError } from '@/lib/api-response';
import { upsertProvider } from '@/lib/vault';
import { touchSession } from '@/lib/vault/store';

export async function POST(request: NextRequest) {
  try {
    requireConsoleOrigin(request);
    await assertWritable();
    touchSession();
    const body = (await request.json()) as {
      id?: string; name?: string; baseUrl?: string; model?: string; apiKey?: string;
    };
    const result = upsertProvider({
      id: body.id, name: body.name ?? '', baseUrl: body.baseUrl ?? '',
      model: body.model ?? '', apiKey: body.apiKey ?? '',
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: (result as { error?: string }).error ?? 'bad request' },
        { status: (result as { status?: number }).status ?? 400 }
      );
    }
    return NextResponse.json({ provider: result.provider }, {headers:{'Cache-Control':'no-store'}});
  } catch (err) {return handleRouteError(err,'Cannot save provider.');}
}