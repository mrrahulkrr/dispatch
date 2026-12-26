'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  fetchHealth,
  fetchPendingDrafts,
  fetchRegions,
  HealthStatus,
  RegionInfo,
} from '@/lib/api';

const FALLBACK_REGIONS: RegionInfo[] = [
  { code: 'US', name: 'United States', flag: '🇺🇸', agents: [] },
  { code: 'UK', name: 'United Kingdom', flag: '🇬🇧', agents: [] },
  { code: 'EU', name: 'European Union', flag: '🇪🇺', agents: [] },
  { code: 'CA', name: 'Canada', flag: '🇨🇦', agents: [] },
  { code: 'IN', name: 'India', flag: '🇮🇳', agents: [] },
];

interface RegionContextValue {
  region: string;
  setRegion: (code: string) => void;
  regions: RegionInfo[];
  health: HealthStatus | null;
  healthChecked: boolean;
  pendingCount: number;
  refreshPendingCount: () => Promise<void>;
}

const RegionContext = createContext<RegionContextValue>({
  region: 'US',
  setRegion: () => {},
  regions: FALLBACK_REGIONS,
  health: null,
  healthChecked: false,
  pendingCount: 0,
  refreshPendingCount: async () => {},
});

export function RegionProvider({ children }: { children: React.ReactNode }) {
  const [region, setRegionState] = useState<string>('US');
  const [regions, setRegions] = useState<RegionInfo[]>(FALLBACK_REGIONS);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthChecked, setHealthChecked] = useState<boolean>(false);
  const [pendingCount, setPendingCount] = useState<number>(0);

  const refreshPendingCount = useCallback(async () => {
    const drafts = await fetchPendingDrafts();
    setPendingCount(drafts.length);
  }, []);

  useEffect(() => {
    Promise.resolve().then(() => {
      const saved = typeof window !== 'undefined' ? localStorage.getItem('dispatch_region') : null;
      if (saved) setRegionState(saved);
    });

    fetchRegions().then((data) => {
      if (data.length > 0) setRegions(data);
    });
    fetchHealth().then((status) => {
      setHealth(status);
      setHealthChecked(true);
    });
    fetchPendingDrafts().then((drafts) => setPendingCount(drafts.length));

    const interval = setInterval(() => {
      fetchHealth().then(setHealth);
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  const setRegion = (code: string) => {
    setRegionState(code);
    if (typeof window !== 'undefined') {
      localStorage.setItem('dispatch_region', code);
    }
  };

  return (
    <RegionContext.Provider
      value={{ region, setRegion, regions, health, healthChecked, pendingCount, refreshPendingCount }}
    >
      {children}
    </RegionContext.Provider>
  );
}

export function useRegion() {
  return useContext(RegionContext);
}
