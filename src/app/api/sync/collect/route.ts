import type { NextRequest } from 'next/server';
import { operation } from '@/lib/sync/operation';
export const POST=(req:NextRequest)=>operation(req,'collect');
