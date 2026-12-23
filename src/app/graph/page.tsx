'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// Legacy route: the relationship graph now lives in the "Graph" view of /agents.
// next.config.ts redirects /graph server-side; this keeps client-side navigation working too.
export default function GraphRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/agents?view=graph');
  }, [router]);
  return null;
}
