import { useEffect, useRef } from 'react';

import { useSettings } from '@/features/settings/store';
import { formatPKR } from '@/lib/money';
import { startOfMonth } from '@/lib/time';
import { showToast } from '@/lib/toast';
import { useNow } from '@/lib/useNow';

import { useMonthEntries } from './hooks';

/**
 * Alerts once per category (per app start) when this month's spending crosses its limit.
 * Mounted above the tabs: notes are added in Chat, where the Overview tab may never have opened.
 */
export function useLimitAlerts(uid: string) {
  const month = useMonthEntries(uid, startOfMonth(useNow()));
  const categoryLimits = useSettings((s) => s.settings.categoryLimits);
  const alerted = useRef(new Set<string>());

  useEffect(() => {
    if (!Object.keys(categoryLimits).length) return;
    const byCategory = new Map<string, number>();
    for (const e of month.data) {
      if (e.type !== 'expense' || e.amount == null) continue;
      const cat = e.category ?? 'other';
      byCategory.set(cat, (byCategory.get(cat) ?? 0) + e.amount);
    }
    for (const [cat, limit] of Object.entries(categoryLimits)) {
      const spent = byCategory.get(cat) ?? 0;
      if (spent > limit && !alerted.current.has(cat)) {
        alerted.current.add(cat);
        showToast({
          key: `limit-${cat}`,
          title: `${cat} limit exceeded`,
          lines: [`${formatPKR(spent)} of ${formatPKR(limit)} this month`],
          tone: 'review',
        });
      }
    }
  }, [month.data, categoryLimits]);
}
