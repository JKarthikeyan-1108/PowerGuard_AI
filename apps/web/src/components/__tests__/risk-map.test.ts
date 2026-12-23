import { describe, it, expect } from 'vitest';
import {
  CHENNAI_CENTER,
  RISK_COLORS,
  buildMeterGeoJson,
  deriveRiskTier,
  mergeHeatmapAndMeters,
} from '../charts/RiskMap';

describe('RiskMap mapcn data helpers (Phase 3)', () => {
  it('centers on Chennai [lng, lat] and classifies risk tiers with distinct colors', () => {
    expect(CHENNAI_CENTER).toEqual([80.2707, 13.0827]);
    expect(deriveRiskTier('CRITICAL', 0.94, 'TAMPERED').tier).toBe('CRITICAL');
    expect(deriveRiskTier('HIGH', 0.72, 'ACTIVE').tier).toBe('HIGH');
    expect(deriveRiskTier(null, 0.5, 'OFFLINE').tier).toBe('MODERATE');
    expect(deriveRiskTier(null, 0.1, 'ACTIVE').tier).toBe('NORMAL');
    expect(new Set(Object.values(RISK_COLORS)).size).toBe(4);
  });

  it('merges /api/analytics/theft-heatmap and /api/meters into clustered GeoJSON points', () => {
    const merged = mergeHeatmapAndMeters(
      [
        { id: 'm1', lat: 13.085, lng: 80.21, riskLevel: 'CRITICAL', probability: 0.95 },
        { id: 'm3', lat: 13.0067, lng: 80.2206, riskLevel: 'HIGH', probability: 0.74 },
      ],
      [
        {
          id: 'm1',
          serialNumber: 'MTR-CHN-001',
          status: 'TAMPERED',
          latitude: 13.085,
          longitude: 80.21,
          transformer: { name: 'Anna Nagar West SS' },
        },
        {
          id: 'm2',
          serialNumber: 'MTR-CHN-002',
          status: 'ACTIVE',
          latitude: 13.0418,
          longitude: 80.2341,
          consumer: { accountNumber: 'ACC-102' },
        },
        {
          id: 'm_no_gps',
          serialNumber: 'MTR-NOGPS',
          status: 'ACTIVE',
          latitude: null,
          longitude: null,
        },
      ]
    );

    expect(merged).toHaveLength(3);
    expect(merged.find((p) => p.id === 'm1')).toMatchObject({
      serialNumber: 'MTR-CHN-001',
      riskTier: 'CRITICAL',
      area: 'Anna Nagar West SS',
    });
    expect(merged.find((p) => p.id === 'm2')).toMatchObject({
      serialNumber: 'MTR-CHN-002',
      riskTier: 'NORMAL',
      area: 'ACC-102',
    });
    expect(merged.find((p) => p.id === 'm3')).toMatchObject({
      id: 'm3',
      riskTier: 'HIGH',
    });

    const geo = buildMeterGeoJson(merged);
    expect(geo.type).toBe('FeatureCollection');
    expect(geo.features).toHaveLength(3);
    expect(geo.features[0].geometry.coordinates).toEqual([80.21, 13.085]);
  });
});
