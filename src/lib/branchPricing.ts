export const BRANCH_MARKUP_MULTIPLIER = 1.12;

export interface CurrentUserMeta {
  id?: string | number;
  role?: string;
  branchId?: number | string | null;
  branchName?: string | null;
  isHq?: boolean;
}

export function getCurrentUserMeta(): CurrentUserMeta {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem('user') || localStorage.getItem('auth_user');
    if (!raw) return {};
    const u = JSON.parse(raw);
    const role = String(u?.role || '').trim();
    const roleLower = role.toLowerCase();
    const branchName = String(u?.branchName || u?.branch_name || '').toLowerCase();
    const isHq =
      ['admin', 'super admin', 'superadmin', 'corporate', 'hq', 'hq staff', 'head office'].includes(roleLower) ||
      branchName.includes('hq') ||
      branchName.includes('head office');
    return {
      id: u?.id,
      role,
      branchId: u?.branchId ?? u?.branch_id ?? null,
      branchName: u?.branchName || u?.branch_name || null,
      isHq,
    };
  } catch {
    return {};
  }
}

export function computeBranchPrice(basePrice: number | string | null | undefined): number {
  const n = Number(basePrice);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Number((n * BRANCH_MARKUP_MULTIPLIER).toFixed(2));
}
