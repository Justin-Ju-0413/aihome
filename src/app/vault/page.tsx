'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// Legacy route: the vault now lives in the "Providers & keys" tab of /models.
// next.config.ts redirects /vault server-side; this keeps client-side navigation working too.
export default function VaultRedirect() {
  const router = useRouter();
  useEffect(() => {
    const q = location.search;
    router.replace('/models?tab=vault' + (q ? '&' + q.slice(1) : ''));
  }, [router]);
  return null;
}
