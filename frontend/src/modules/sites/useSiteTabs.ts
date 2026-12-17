import { useSearchParams } from 'react-router-dom';
import type { ScopeType } from '../../shared/api/types';
import { useAccess } from '../../shared/auth/useAccess';

/**
 * Tabs of a site workspace (`?tab=` in the URL) limited to what the user may read on this site, so a role neither
 * sees nor fetches lists outside its permissions. `current` falls back to the first readable tab (undefined if none).
 */
export function useSiteTabs<K extends string>(readPerm: Record<K, string>, scopeType: ScopeType, siteId: string) {
  const { canAt } = useAccess();
  const [params, setParams] = useSearchParams();
  const tabs = (Object.keys(readPerm) as K[]).filter((k) => canAt(readPerm[k], scopeType, siteId));
  const requested = params.get('tab') as K | null;
  const current = requested && tabs.includes(requested) ? requested : tabs[0];
  return { tabs, current, readable: (k: K) => tabs.includes(k), select: (k: K) => setParams({ tab: k }) };
}
