import { test, expect } from '@playwright/test';

for (const width of [320, 375, 768, 1024]) {
  test(`${width}px 手機與平板預約視窗能閱讀與操作`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 900 });
    await context.route('**/sw.js*', route => route.abort());
    await context.route('**/ipad-battery-monitor/data.json*', route => route.fulfill({ json: {
      generatedAt: new Date().toISOString(), thresholds: { low: 50, critical: 20, staleHours: 72 },
      devices: [{cart:'STU3', slot:1, battery:30, reportedAt:new Date().toISOString()}]
    }}));
    await page.goto('/index.html');
    await expect(page.getByRole('button', { name: '預約' }).first()).toBeVisible({timeout:15000});
    await page.locator('#roomSelect').selectOption('三年級IPAD車(28台)');
    await expect(page.locator('#mainBatteryStatus')).toContainText('1 台');
    // 使用隔離資料測量預約視窗，避免測試依賴正式 Firestore。
    await page.evaluate(() => {
      document.querySelector('#modalRoomSelect').value = '三年級IPAD車(28台)';
      document.querySelector('#modalOverlay').classList.add('active');
      window.batteryStatus.update('modalBatteryStatus', '三年級IPAD車(28台)');
    });
    const modal = page.locator('#modalOverlay');
    await expect(modal).toHaveClass(/active/);
    const link = modal.locator('.battery-monitor-btn');
    await expect(link).toBeVisible();
    await expect.poll(() => link.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    const geometry = await link.evaluate(el => ({ height:el.getBoundingClientRect().height, right:el.getBoundingClientRect().right, viewport:innerWidth, docWidth:document.documentElement.scrollWidth }));
    expect(geometry.height).toBeGreaterThanOrEqual(44);
    expect(geometry.right).toBeLessThanOrEqual(width + 1);
    expect(geometry.docWidth).toBeLessThanOrEqual(width + 1);
    await expect(modal.locator('#modalRoomSelect')).toHaveValue('三年級IPAD車(28台)');
  });
}
