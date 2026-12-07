'use client';

import React from 'react';
import { Phone } from 'lucide-react';
import { formatPhoneNumber } from '@/lib/formatters';

export const WhatsAppIcon: React.FC<{ size?: number; className?: string }> = ({ size = 14, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M16.004 2.667C8.64 2.667 2.667 8.637 2.667 16c0 2.617.756 5.058 2.063 7.12L2.667 29.333l6.38-2.017A13.28 13.28 0 0 0 16.004 29.333c7.363 0 13.329-5.97 13.329-13.333 0-7.364-5.966-13.333-13.33-13.333Z"
      fill="#25D366"
    />
    <path
      d="M22.927 19.865c-.325-.163-1.923-.949-2.221-1.057-.298-.109-.515-.163-.732.162-.217.325-.84 1.057-1.03 1.274-.19.217-.38.244-.705.082-.325-.163-1.373-.506-2.615-1.613-.967-.862-1.62-1.927-1.81-2.252-.19-.325-.02-.501.143-.663.146-.146.325-.38.488-.57.163-.19.217-.325.325-.542.109-.217.055-.407-.027-.57-.081-.162-.732-1.763-1.003-2.414-.264-.635-.532-.549-.732-.559-.19-.01-.407-.012-.624-.012-.217 0-.57.081-.868.407-.298.325-1.139 1.113-1.139 2.713s1.166 3.147 1.329 3.364c.163.217 2.295 3.504 5.56 4.914.777.336 1.383.536 1.856.686.78.248 1.49.213 2.05.129.625-.093 1.923-.786 2.194-1.545.271-.76.271-1.41.19-1.546-.082-.135-.298-.217-.624-.38Z"
      fill="#FFFFFF"
    />
  </svg>
);

export interface ContactPhoneLinkProps {
  phone?: string | null;
  country?: string | null;
  className?: string;
  name?: string | null;
  showWhatsApp?: boolean;
}

export const ContactPhoneLink: React.FC<ContactPhoneLinkProps> = ({
  phone,
  country,
  className = '',
  name,
  showWhatsApp = true
}) => {
  if (!phone || !phone.trim()) {
    return <span className="text-zinc-400 text-xs italic font-medium">—</span>;
  }

  const trimmed = phone.trim();
  const formattedDisplay = formatPhoneNumber(trimmed, country);
  const cleanTel = (formattedDisplay || trimmed).replace(/[^\d+]/g, '');
  const digitsOnly = trimmed.replace(/\D/g, '');
  const waNumber = digitsOnly.length === 10 ? `91${digitsOnly}` : digitsOnly;
  const isDirectable = cleanTel.length >= 7;

  return (
    <div
      className={`inline-flex items-center gap-1.5 ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      {isDirectable ? (
        <a
          href={`tel:${cleanTel}`}
          data-prevent-row-click
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-zinc-800 hover:text-[#C82A2B] transition-colors group/tel cursor-pointer"
          title={`Call ${formattedDisplay || trimmed} (direct to supported dialer)`}
        >
          <Phone size={11} className="text-[#9E1B1D] group-hover/tel:scale-110 transition-transform shrink-0" />
          <span>{formattedDisplay || trimmed}</span>
        </a>
      ) : (
        <span className="text-xs font-mono font-medium text-zinc-700">{formattedDisplay || trimmed}</span>
      )}

      {showWhatsApp && digitsOnly.length >= 10 && (
        <a
          href={`https://wa.me/${waNumber}${name ? `?text=${encodeURIComponent(`Hello ${name},`)}` : ''}`}
          target="_blank"
          rel="noopener noreferrer"
          data-prevent-row-click
          onClick={(e) => e.stopPropagation()}
          className="p-1 rounded-md text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 transition-all shrink-0 cursor-pointer"
          title={`Open WhatsApp chat with ${formattedDisplay || trimmed}`}
        >
          <WhatsAppIcon size={15} className="shrink-0" />
        </a>
      )}
    </div>
  );
};
