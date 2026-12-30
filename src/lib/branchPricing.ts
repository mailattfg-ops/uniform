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

export function computeBranchPrice(
  basePrice: number | string | null | undefined,
  markupPercent = 12
): number {
  const n = Number(basePrice);
  if (!Number.isFinite(n) || n <= 0) return 0;
  const pct = Number.isFinite(Number(markupPercent)) && Number(markupPercent) >= 0 ? Number(markupPercent) : 12;
  return Number((n * (1 + pct / 100)).toFixed(2));
}

export function isFactoryBranch(branch: any): boolean {
  if (!branch) return false;
  if (branch.is_factory === true || branch.has_warehouse === false) return true;
  const tier = String(branch.tier || '').trim().toLowerCase();
  const name = String(branch.name || '').trim().toLowerCase();
  return tier === 'factory' || name.includes('factory');
}

export function isHqWarehouse(branch: any): boolean {
  if (!branch || isFactoryBranch(branch)) return false;
  if (branch.is_hq === true) return true;
  const tier = String(branch.tier || '').trim().toLowerCase();
  const name = String(branch.name || '').trim().toLowerCase();
  const code = String(branch.code || '').trim().toLowerCase();
  return tier === 'corporate' || name.includes('hq') || name.includes('head office') || code === 'hq';
}

export function formatWarehouseLabel(branch: any): string {
  if (!branch) return '';
  const name = branch.name || branch.branch_name || `Branch #${branch.id}`;
  const code = branch.code || branch.branch_code || '';
  if (isHqWarehouse(branch)) {
    return code ? `${name} (${code}) — Central Warehouse` : `${name} — Central Warehouse`;
  }
  return code ? `${name} (${code})` : name;
}
