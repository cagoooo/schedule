import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { describe: summarize } = require('../../battery-status.js');

describe('平板車電量摘要', () => {
  const now = Date.parse('2026-12-03T10:00:00Z');
  const data = {
    generatedAt: '2026-12-03T09:50:00Z', thresholds: { low: 50, critical: 20, staleHours: 72 },
    devices: [
      { cart: 'STU3', slot: 2, battery: 18, reportedAt: '2026-12-03T09:00:00Z' },
      { cart: 'STU3', slot: 1, battery: 40, reportedAt: '2026-12-03T09:00:00Z' },
      { cart: 'STU3', slot: 3, battery: 90, reportedAt: '2026-11-29T09:00:00Z' },
      { cart: 'STU3', slot: 4, battery: null, reportedAt: '2026-12-03T09:00:00Z' },
      { cart: 'STU4', slot: 1, battery: 100, reportedAt: '2026-12-03T09:00:00Z' },
    ]
  };
  it('只整理指定車輛，區分低電量、危險與無法判斷的資料', () => {
    const result = summarize(data, 'STU3', 28, now);
    expect(result.devices.map(d => d.level)).toEqual(['low', 'critical', 'unknown', 'unknown']);
    expect(result.devices.map(d => d.slot)).toEqual([1, 2, 3, 4]);
    expect(result.expected).toBe(28);
    expect(result.oldSnapshot).toBe(false);
  });
  it('彙整時間過舊或無效時提示，避免誤認為新資料', () => {
    expect(summarize({ ...data, generatedAt: '2026-12-03T07:00:00Z' }, 'STU3', 28, now).oldSnapshot).toBe(true);
    expect(summarize({ ...data, generatedAt: null }, 'STU3', 28, now).oldSnapshot).toBe(true);
  });
  it('拒絕格式錯誤的資料', () => {
    expect(() => summarize({}, 'STU3', 28, now)).toThrow();
  });
});
