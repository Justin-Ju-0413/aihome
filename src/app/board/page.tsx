'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// Legacy route: the kanban board now lives in the "Board" view of /agents.
// next.config.ts redirects /board server-side; this keeps client-side navigation working too.
export default function BoardRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/agents?view=board');
  }, [router]);
  return null;
}
