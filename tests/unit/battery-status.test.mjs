import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRequire } from 'node:module';
import { loadApp } from './app-loader.mjs';
const require = createRequire(import.meta.url);
const { describe: summarize, render } = require('../../battery-status.js');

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
    expect(result.lowDevices.map(d => d.slot)).toEqual([1, 2]);
    expect(result.criticalCount).toBe(1);
    expect(result.unknownCount).toBe(2);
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

describe('平板車電量精簡版面渲染', () => {
  const now = Date.parse('2026-12-03T10:00:00Z');
  const baseData = {
    generatedAt: '2026-12-03T09:50:00Z',
    thresholds: { low: 50, critical: 20, staleHours: 72 },
  };

  it('全部電量正常時不顯示每台清單，只保留精簡狀態與監控站跳轉按鈕', () => {
    const healthyDevices = Array.from({ length: 28 }, (_, i) => ({
      cart: 'STU3',
      slot: i + 1,
      battery: 85,
      reportedAt: '2026-12-03T09:30:00Z',
    }));
    const panel = document.createElement('div');
    panel.id = 'modalBatteryStatus';
    panel.className = 'battery-panel';

    render(panel, summarize({ ...baseData, devices: healthyDevices }, 'STU3', 28, now));

    expect(panel.classList.contains('battery-panel--ok')).toBe(true);
    expect(panel.querySelector('details')).toBeNull();
    expect(panel.querySelector('.battery-low-section')).toBeNull();
    expect(panel.querySelectorAll('.battery-chip')).toHaveLength(0);

    const btn = panel.querySelector('a.battery-monitor-btn');
    expect(btn).not.toBeNull();
    expect(btn.href).toBe('https://cagoooo.github.io/ipad-battery-monitor/');
    expect(btn.target).toBe('_blank');
    expect(btn.rel).toContain('noopener');
    expect(btn.textContent).toContain('iPad 電量監控站');
  });

  it('有低電量時僅顯示低電量機台標籤，不列出正常或過舊機台', () => {
    const mixedDevices = [
      { cart: 'STU3', slot: 1, battery: 95, reportedAt: '2026-12-03T09:30:00Z' },
      { cart: 'STU3', slot: 2, battery: 15, reportedAt: '2026-12-03T09:30:00Z' },
      { cart: 'STU3', slot: 5, battery: 38, reportedAt: '2026-12-03T09:30:00Z' },
      { cart: 'STU3', slot: 9, battery: 80, reportedAt: '2026-11-28T09:30:00Z' },
    ];
    const panel = document.createElement('div');
    panel.className = 'battery-panel';

    render(panel, summarize({ ...baseData, devices: mixedDevices }, 'STU3', 28, now));

    expect(panel.classList.contains('battery-panel--critical')).toBe(true);
    expect(panel.querySelector('details')).toBeNull();
    const chips = Array.from(panel.querySelectorAll('.battery-chip'));
    expect(chips).toHaveLength(2);
    expect(chips[0].textContent).toContain('2 號');
    expect(chips[0].textContent).toContain('15%');
    expect(chips[0].classList.contains('battery-chip--critical')).toBe(true);
    expect(chips[1].textContent).toContain('5 號');
    expect(chips[1].textContent).toContain('38%');
    expect(chips[1].classList.contains('battery-chip--low')).toBe(true);
    expect(panel.querySelector('a.battery-monitor-btn')).not.toBeNull();
  });

  it('僅有低電量但無急需充電機台時套用 warning 樣式', () => {
    const devices = [
      { cart: 'STU4', slot: 3, battery: 42, reportedAt: '2026-12-03T09:30:00Z' },
      { cart: 'STU4', slot: 4, battery: 90, reportedAt: '2026-12-03T09:30:00Z' },
    ];
    const panel = document.createElement('div');
    panel.className = 'battery-panel';

    render(panel, summarize({ ...baseData, devices }, 'STU4', 28, now));

    expect(panel.classList.contains('battery-panel--warning')).toBe(true);
    expect(panel.querySelectorAll('.battery-chip')).toHaveLength(1);
    expect(panel.querySelector('.battery-badge')?.textContent).toBe('低電量提醒');
  });
});

describe('切換平板車後的自動捲動定位', () => {
  const { getCalendarScrollTarget, scrollToCalendar } = loadApp();

  afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
  });

  it('電量區塊顯示時，捲動目標應指向 #mainBatteryStatus 以同時呈現電量與日曆', () => {
    document.body.innerHTML = `
      <header class="header"></header>
      <div id="mainBatteryStatus" class="battery-panel"></div>
      <section class="calendar-container"></section>
    `;
    const batteryPanel = document.getElementById('mainBatteryStatus');
    const calendar = document.querySelector('.calendar-container');
    batteryPanel.scrollIntoView = vi.fn();
    calendar.scrollIntoView = vi.fn();

    expect(getCalendarScrollTarget()).toBe(batteryPanel);

    vi.useFakeTimers();
    scrollToCalendar(0);
    vi.runAllTimers();

    expect(batteryPanel.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(calendar.scrollIntoView).not.toHaveBeenCalled();
  });

  it('非平板車（電量區塊隱藏）時，捲動目標維持 .calendar-container', () => {
    document.body.innerHTML = `
      <header class="header"></header>
      <div id="mainBatteryStatus" class="battery-panel" hidden></div>
      <section class="calendar-container"></section>
    `;
    const batteryPanel = document.getElementById('mainBatteryStatus');
    const calendar = document.querySelector('.calendar-container');
    batteryPanel.scrollIntoView = vi.fn();
    calendar.scrollIntoView = vi.fn();

    expect(getCalendarScrollTarget()).toBe(calendar);

    vi.useFakeTimers();
    scrollToCalendar(0);
    vi.runAllTimers();

    expect(calendar.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(batteryPanel.scrollIntoView).not.toHaveBeenCalled();
  });
});

it('全部回報過舊或整批資料過期時標示待確認，不宣稱電量正常', () => {
  const now = Date.parse('2026-12-04T10:00:00Z');
  const data = { generatedAt:'2026-12-04T09:30:00Z', devices:[{cart:'STU3',slot:1,battery:90,reportedAt:'2026-11-30T09:30:00Z'}] };
  const panel = document.createElement('div');
  render(panel, summarize(data, 'STU3', 1, now), '三年級IPAD車(28台)');
  expect(panel.querySelector('.battery-badge').textContent).toBe('資料待確認');
  expect(panel.textContent).toContain('三年級平板車');
  expect(panel.textContent).toContain('1 台資料過舊或未回報');
  expect(panel.textContent).not.toContain('電量正常');
  const old = summarize({...data, generatedAt:'2026-12-04T06:00:00Z',devices:[{...data.devices[0],reportedAt:'2026-12-04T09:00:00Z',battery:50}]}, 'STU3', 1, now);
  render(panel, old);
  expect(panel.querySelector('.battery-badge').textContent).toBe('資料待確認');
  expect(panel.textContent).toContain('50% 以上');
  expect(panel.textContent).toContain('資料超過 2 小時');
});
