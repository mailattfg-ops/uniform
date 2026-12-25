/**
 * Unified Document Number Generator (Frontend Utility)
 * 
 * Format:
 * [PREFIX][Branch NO]-[FY YY][MM][nth document]  (+ /[rev] for QT and PR)
 * e.g. QT01-261206/01, INV01-261205, SO00-261203 (HQ = 00, BR01 = 01, BR02 = 02)
 * Older documents keep the legacy format PREFIX-IU01-26/1206(/01).
 * 
 * Financial Year Cycle:
 * - Starts April 1 and ends March 31.
 * - Changes to next year ONLY after March.
 * - e.g. Nov 2026 -> 26, Jan 2027 -> 26, Mar 2027 -> 26, Apr 2027 -> 27.
 * 
 * Prefixes:
 * - Quotation: QT
 * - Customer Payment: CP
 * - Sales Order: SO
 * - Packing: PK
 * - Shipping: DC
 * - Proforma: PR
 * - Invoice: INV
 * - Expenses: EXP
 * - Journal: JV
 * - Credit Note: CN
 * - Purchase Order: PO
 */

export const DOCUMENT_PREFIXES = {
  QUOTATION: 'QT',
  CUSTOMER_PAYMENT: 'CP',
  SALES_ORDER: 'SO',
  PACKING: 'PK',
  SHIPPING: 'DC',
  PROFORMA: 'PR',
  INVOICE: 'INV',
  EXPENSES: 'EXP',
  JOURNAL: 'JV',
  CREDIT_NOTE: 'CN',
  PURCHASE_ORDER: 'PO',
  STOCK_TRANSFER: 'STI'
} as const;

export type DocumentPrefix =
  | 'QT'
  | 'CP'
  | 'SO'
  | 'PK'
  | 'DC'
  | 'PR'
  | 'INV'
  | 'EXP'
  | 'JV'
  | 'CN'
  | 'PO'
  | string;

/**
 * 2-digit branch number used in document numbers.
 * HQ / Corporate / Factory -> '00'; BR01 -> '01'; BR02 -> '02'.
 * Accepts a branch object ({ code, tier, is_hq, is_factory }) or a branch code.
 * A bare numeric id can't be mapped on the client, so it is used as-is (best effort,
 * only for display fallbacks; real numbers always come from the backend).
 */
export function extractBranchNo(branch?: any): string {
  if (branch === null || branch === undefined || branch === '') return '00';
  if (typeof branch === 'object') {
    if (branch.is_hq || branch.is_factory || branch.tier === 'Corporate' || branch.tier === 'Factory') return '00';
    if (branch.code) return extractBranchNo(String(branch.code));
    return extractBranchNo(branch.id ?? branch.branch_id);
  }
  const str = String(branch).trim().toUpperCase();
  const br = str.match(/^BR-?0*(\d+)$/);
  if (br) return br[1].padStart(2, '0');
  if (/^(CORP|HQ|FACT)/.test(str)) return '00';
  const num = parseInt(str.replace(/\D/g, '') || '0', 10);
  if (isNaN(num) || num <= 0) return '00';
  return String(num).padStart(2, '0');
}

/**
 * Calculates Indian Financial Year last 2 digits.
 * Changes to next year strictly after March 31st (i.e. starting April 1st).
 */
export function getFinancialYearYY(dateInput: Date | string | number = new Date()): string {
  const d = new Date(dateInput);
  const validDate = isNaN(d.getTime()) ? new Date() : d;
  const month = validDate.getMonth() + 1; // 1 (Jan) - 12 (Dec)
  const fullYear = validDate.getFullYear();
  const fyStartYear = month >= 4 ? fullYear : fullYear - 1;
  return String(fyStartYear).slice(-2);
}

/**
 * Gets 2-digit calendar month number (01 - 12).
 */
export function getMonthNumber(dateInput: Date | string | number = new Date()): string {
  const d = new Date(dateInput);
  const validDate = isNaN(d.getTime()) ? new Date() : d;
  return String(validDate.getMonth() + 1).padStart(2, '0');
}

export interface FormatDocumentNumberOptions {
  prefix: DocumentPrefix;
  branch?: any;
  branchNo?: string;
  date?: Date | string | number;
  seq?: number | string;
  rev?: number | string;
}

/**
 * Formats a document number synchronously given components.
 * Pattern: [PREFIX][Branch NO]-[FY][MM][seq] (and /[rev] for QT/PR)
 */
export function formatDocumentNumber({
  prefix,
  branch,
  branchNo: branchNoIn,
  date = new Date(),
  seq = 1,
  rev = 1
}: FormatDocumentNumberOptions): string {
  const cleanPrefix = (prefix || 'DOC').toUpperCase();
  const branchNo = branchNoIn ? String(branchNoIn).replace(/\D/g, '').padStart(2, '0') : extractBranchNo(branch);
  const fyYY = getFinancialYearYY(date);
  const monthNo = getMonthNumber(date);
  const nth = Math.max(1, parseInt(String(seq).replace(/\D/g, '') || '1', 10));
  const nthFormatted = String(nth).padStart(2, '0');

  // Quotation and Proforma numbers include the version series (/01 for main, /02 for revised, etc.)
  if (cleanPrefix === 'QT' || cleanPrefix === 'PR') {
    const revNum = Math.max(1, parseInt(String(rev).replace(/\D/g, '') || '1', 10));
    const revFormatted = String(revNum).padStart(2, '0');
    return `${cleanPrefix}${branchNo}-${fyYY}${monthNo}${nthFormatted}/${revFormatted}`;
  }

  return `${cleanPrefix}${branchNo}-${fyYY}${monthNo}${nthFormatted}`;
}

export interface ParsedDocumentNumber {
  prefix: string;
  branchNo: string;
  yy: string;
  mm: string;
  seq: number;
  rev: number | null;
  format: 'new' | 'legacy';
}

/** Parses both the new (QT01-261206/01) and legacy (QT-IU01-26/1206/01) formats. */
export function parseDocumentNumber(no?: string | null): ParsedDocumentNumber | null {
  const s = String(no || '').trim().toUpperCase();
  let m = s.match(/^([A-Z]+)(\d{2})-(\d{2})(\d{2})(\d{2,})(?:\/(\d{2,}))?$/);
  if (m) return { prefix: m[1], branchNo: m[2], yy: m[3], mm: m[4], seq: parseInt(m[5], 10), rev: m[6] ? parseInt(m[6], 10) : null, format: 'new' };
  m = s.match(/^([A-Z]+)-IU(\d{2,})-(\d{2})\/(\d{2})(\d{2,})(?:\/(\d{2,}))?$/);
  if (m) return { prefix: m[1], branchNo: m[2], yy: m[3], mm: m[4], seq: parseInt(m[5], 10), rev: m[6] ? parseInt(m[6], 10) : null, format: 'legacy' };
  return null;
}

/** True when `no` is a document number with this prefix, in either format (QT-..., QT01-...). */
export function isDocNumber(no: string | null | undefined, prefix: string): boolean {
  if (!no) return false;
  return new RegExp('^' + prefix.toUpperCase() + '(?:-|\\d{2}-)').test(String(no).trim().toUpperCase());
}

/** Swaps the prefix of a document number in either format: QT01-261206/01 -> PR01-261206/01. */
export function swapDocPrefix(no: string, from: string, to: string): string {
  return String(no).replace(new RegExp('^' + from + '(?=-|\\d{2}-)', 'i'), to);
}
