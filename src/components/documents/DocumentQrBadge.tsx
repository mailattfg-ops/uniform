'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import api from '@/lib/api';

export type VerifiableDocType =
  | 'quotation'
  | 'order'
  | 'proforma'
  | 'invoice'
  | 'challan'
  | 'jobcard';

const verifyPathCache = new Map<string, string>();

export function buildPublicDocUrl(verifyPath: string): string {
  const envBase = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/+$/, '');
  const origin = envBase || (typeof window !== 'undefined' ? window.location.origin : '');
  return origin ? `${origin}${verifyPath}` : verifyPath;
}

export async function getDocumentQrDataUrl(
  docType: VerifiableDocType,
  docId: string | number,
  size = 140
): Promise<string> {
  if (!docId) return '';
  const key = `${docType}:${docId}`;
  let verifyPath = verifyPathCache.get(key) || '';
  if (!verifyPath) {
    try {
      const res = await api.get('/doc-verify/sign', {
        params: { type: docType, id: String(docId) },
      });
      verifyPath = res.data?.verify_path || '';
      if (verifyPath) verifyPathCache.set(key, verifyPath);
    } catch {
      return '';
    }
  }
  if (!verifyPath) return '';
  const fullUrl = buildPublicDocUrl(verifyPath);
  try {
    return await QRCode.toDataURL(fullUrl, { width: size, margin: 1 });
  } catch {
    return '';
  }
}

interface DocumentQrBadgeProps {
  docType: VerifiableDocType;
  docId?: string | number | null;
  docNo?: string | null;
  size?: number;
  className?: string;
}

export const DocumentQrBadge: React.FC<DocumentQrBadgeProps> = ({
  docType,
  docId,
  docNo,
  size = 64,
  className = '',
}) => {
  const [qrUrl, setQrUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    if (!docId) {
      setQrUrl('');
      return;
    }
    getDocumentQrDataUrl(docType, docId, Math.max(120, size * 2)).then((url) => {
      if (active) setQrUrl(url);
    });
    return () => {
      active = false;
    };
  }, [docType, docId, size]);

  if (!docId || !qrUrl) return null;

  return (
    <div
      className={`inline-flex flex-col items-center p-1.5 rounded-lg border border-zinc-200 bg-white text-center shrink-0 ${className}`}
      title={docNo ? `Scan QR to view PDF for ${docNo}` : 'Scan QR to view PDF'}
    >
      <img
        src={qrUrl}
        alt={`QR ${docNo || docType}`}
        style={{ width: size, height: size }}
        className="block object-contain"
      />
      <span className="text-[8px] font-bold uppercase tracking-wider text-zinc-500 mt-0.5 leading-none">
        Scan PDF
      </span>
    </div>
  );
};

export default DocumentQrBadge;
