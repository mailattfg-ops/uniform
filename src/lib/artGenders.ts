'use client';

import { useState, useEffect } from 'react';
import api from '@/lib/api';

export interface ArtGenderOption {
  id: number | string;
  code: string;
  name: string;
}

let cachedArtGenders: ArtGenderOption[] | null = null;
let inflightPromise: Promise<ArtGenderOption[]> | null = null;

export async function fetchArtGenders(force = false): Promise<ArtGenderOption[]> {
  if (!force && cachedArtGenders) return cachedArtGenders;
  if (!force && inflightPromise) return inflightPromise;

  inflightPromise = api
    .get('/art-number-hub/genders')
    .then((res) => {
      const list = Array.isArray(res.data) ? res.data : [];
      cachedArtGenders = list;
      return list;
    })
    .catch(() => cachedArtGenders || [])
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}

export function useArtGenders() {
  const [genders, setGenders] = useState<ArtGenderOption[]>(cachedArtGenders || []);
  const [loading, setLoading] = useState(!cachedArtGenders);

  useEffect(() => {
    let active = true;
    fetchArtGenders().then((list) => {
      if (active) {
        setGenders(list);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return { genders, loading };
}

function genderGroup(val: string): 'male' | 'female' | 'unisex' | string {
  const g = String(val || '').trim().toLowerCase();
  if (!g || g === 'all' || g === 'unisex' || g === 'common') return 'unisex';
  if (['male', 'm', 'boy', 'boys', 'men', 'man', 'gents', 'gent'].includes(g)) return 'male';
  if (['female', 'f', 'girl', 'girls', 'women', 'woman', 'ladies'].includes(g)) return 'female';
  return g;
}

/**
 * For grouping people (entities) under the Art Number Hub genders: a person belongs
 * to the gender named exactly like theirs (Girls, not also Ladies). Only a legacy
 * value that is not one of the hub names (e.g. "Female") falls back to the group match.
 */
export function matchesHubGender(
  recordGender: string | null | undefined,
  targetGender: string | null | undefined,
  hubGenderNames: string[]
): boolean {
  const target = String(targetGender || '').trim().toLowerCase();
  if (!target || target === 'all') return true;
  const rec = String(recordGender || '').trim().toLowerCase();
  if (!rec) return false;
  if (rec === target) return true;
  if (hubGenderNames.some((n) => String(n).trim().toLowerCase() === rec)) return false;
  return matchesGenderValue(recordGender, targetGender, false);
}

export function matchesGenderValue(
  recordGender: string | null | undefined,
  targetGender: string | null | undefined,
  treatUnisexAsMatch = false
): boolean {
  const target = String(targetGender || '').trim();
  if (!target || target.toLowerCase() === 'all') return true;
  const rec = String(recordGender || '').trim();
  if (treatUnisexAsMatch && (!rec || genderGroup(rec) === 'unisex')) return true;
  if (!rec) return false;
  if (rec.toLowerCase() === target.toLowerCase()) return true;
  const g1 = genderGroup(rec);
  const g2 = genderGroup(target);
  return g1 === g2 && g1 !== '';
}
