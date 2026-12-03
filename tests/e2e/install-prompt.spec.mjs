import { test, expect } from '@playwright/test';

for (const width of [320, 375, 768, 1440]) {
  test(`${width}px 安裝提示保持易讀並保留按鈕`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 850 });
    await context.route('**/sw.js*', route => route.abort());
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.removeItem('pwaInstalled');
      localStorage.removeItem('pwaInstallDismissedTime');
      window.dispatchEvent(new Event('beforeinstallprompt', {cancelable:true}));
    });
    const panel = page.locator('#pwa-install-prompt');
    await expect(panel).toBeVisible({timeout:12000});
    await expect(panel.getByRole('heading', { name:'將預約系統加到主畫面' })).toBeVisible();
    const title = panel.locator('h3');
    const geometry = await title.evaluate(el => { const r = el.getBoundingClientRect(); const p = el.closest('.pwa-prompt').getBoundingClientRect(); return {width:r.width, height:r.height, left:p.left, right:p.right}; });
    expect(geometry.width).toBeGreaterThan(150);
    expect(geometry.height).toBeLessThan(60);
    expect(geometry.left).toBeGreaterThanOrEqual(0);
    expect(geometry.right).toBeLessThanOrEqual(width);
    for (const button of [panel.locator('#btnPwaInstall'), panel.locator('#btnPwaDismiss')]) {
      await expect(button).toBeVisible();
      await expect.poll(() => button.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    }
    await expect(page.locator('#btnFeedbackFab')).toBeHidden();
    await panel.locator('#btnPwaDismiss').click();
    await expect(panel).toBeHidden({timeout:3000});
    expect(await page.evaluate(() => Number(localStorage.getItem('pwaInstallDismissedTime')))).toBeGreaterThan(0);
  });
}

test('出現版本更新通知時，安裝提示讓位', async ({page, context}) => {
  await context.route('**/sw.js*', route => route.abort());
  await page.goto('/');
  await page.evaluate(() => {
    document.querySelector('#pwa-install-prompt').classList.remove('hidden');
    const banner = document.createElement('div'); banner.className = 'pwa-update-banner show'; document.body.append(banner);
  });
  await expect(page.locator('#pwa-install-prompt')).toBeHidden();
});
