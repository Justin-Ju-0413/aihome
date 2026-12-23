'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// Legacy route: skill sync now lives in the "Sync" tab of /skills.
// next.config.ts redirects /sync server-side; this keeps client-side navigation working too.
export default function SyncRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/skills?tab=sync');
  }, [router]);
  return null;
}
