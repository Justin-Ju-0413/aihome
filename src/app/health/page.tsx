'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// Legacy route: workspace diagnostics now live in the "Diagnostics" tab of /settings.
// next.config.ts redirects /health server-side; this keeps client-side navigation working too.
export default function HealthRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/settings?tab=diagnostics');
  }, [router]);
  return null;
}
