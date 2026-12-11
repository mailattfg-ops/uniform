'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function PurchaseGrnRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/inventory/grn');
  }, [router]);

  return (
    <div className="p-8 text-center text-sm text-slate-500">
      Redirecting to Inventory → GRN Entry...
    </div>
  );
}
