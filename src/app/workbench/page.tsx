'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// Legacy route: platforms & balances now live in the "Sites & balances" tab of /models.
// next.config.ts redirects /workbench server-side; this keeps client-side navigation working too.
export default function WorkbenchRedirect() {
  const router = useRouter();
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const qs = new URLSearchParams({ tab: 'workbench' });
    const query = q.get('q');
    if (query) qs.set('q', query);
    router.replace('/models?' + qs.toString());
  }, [router]);
  return null;
}
