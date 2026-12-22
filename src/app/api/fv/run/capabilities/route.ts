import { NextResponse } from 'next/server';
import { ensureFvInit } from '@/lib/fv/init';
import { getConsoleProviderProfiles } from '@/lib/fv/orchestrator';

export async function GET() {
  ensureFvInit();
  return NextResponse.json(getConsoleProviderProfiles());
}
