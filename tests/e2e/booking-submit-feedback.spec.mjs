import { test, expect } from '@playwright/test';
test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({page}) => {
  await page.route('**/sw.js*', route => route.abort());
  await page.goto('/index.html');
  await page.waitForFunction(() => typeof submitBooking === 'function');
  await page.evaluate(() => {
    window.fake = { fetchCount:0, commits:0, writes:[], toasts:[], refreshRoom:null, refreshOptions:null };
    checkRateLimit = () => ({allowed:true});
    recordBooking = () => {};
    incrementRoomUsage = () => {};
    logSystemAction = () => {};
    showToast = (message, type) => window.fake.toasts.push({message,type});
    isRoomLockedByAnnouncement = () => false;
    fetchRoomSlots = () => { window.fake.fetchCount++; return new Promise(resolve => { window.fake.resolveSlots = resolve; }); };
    bookingsCollection.where = () => ({where() { return this; }, async get() { return {docs:[]}; }});
    bookingsCollection.doc = () => ({id:'isolated-test'});
    db.batch = () => ({set(ref,data) { window.fake.writes.push({id:ref.id,room:data.room}); }, async commit() { window.fake.commits++; }});
    loadBookingsFromFirebase = (force, options) => { window.fake.refreshRoom = getSelectedRoom(); window.fake.refreshOptions = options; return new Promise(resolve => {window.fake.resolveRefresh = resolve;}); };
    selectedDate = '2026/12/04';
    document.querySelector('#modalOverlay').classList.add('active');
    document.querySelector('#modalRoomSelect').value = '四年級IPAD車(28台)';
    document.querySelector('#bookerName').value = '模擬老師';
    document.querySelector('#periodCheckboxes').innerHTML = '<input type="checkbox" value="period1" checked>';
    document.querySelector('#repeatBooking').checked = false;
    document.querySelector('#batchBooking').checked = false;
  });
});

test('送出後立即鎖定，寫入完成即顯示成功，不等待日曆重讀', async ({page}) => {
  await page.evaluate(() => { window.firstSubmit = submitBooking(); window.secondSubmit = submitBooking(); });
  await expect(page.locator('#btnModalSubmit')).toBeDisabled();
  expect(await page.evaluate(() => window.fake.fetchCount)).toBe(1);
  await page.evaluate(() => window.fake.resolveSlots([]));
  await expect.poll(() => page.evaluate(() => window.fake.commits)).toBe(1);
  await expect(page.locator('#modalOverlay')).not.toHaveClass(/active/);
  expect(await page.evaluate(() => window.fake.toasts)).toContainEqual({message:'預約成功！',type:'success'});
  expect(await page.evaluate(() => window.fake.refreshRoom)).toBe('四年級IPAD車(28台)');
  expect(await page.evaluate(() => window.fake.refreshOptions.suppressErrorToast)).toBe(true);
  expect(await page.evaluate(() => window.fake.writes)).toEqual([{id:'isolated-test',room:'四年級IPAD車(28台)'}]);
  await page.evaluate(() => window.fake.resolveRefresh());
});

test('固定不開放時不寫入，並解除按鈕鎖定', async ({page}) => {
  await page.evaluate(() => { window.firstSubmit = submitBooking(); });
  await page.evaluate(() => window.fake.resolveSlots(['fri_period1']));
  await expect(page.locator('#btnModalSubmit')).toBeEnabled();
  expect(await page.evaluate(() => window.fake.commits)).toBe(0);
  expect(await page.evaluate(() => window.fake.toasts.some(t => t.message.includes('固定禁排時段')))).toBe(true);
});

test('寫入失敗時維持彈窗並提示失敗', async ({page}) => {
  await page.evaluate(() => {
    db.batch = () => ({set() {}, async commit() { throw new Error('mock network failure'); }});
    window.firstSubmit = submitBooking(); window.fake.resolveSlots([]);
  });
  await expect(page.locator('#btnModalSubmit')).toBeEnabled();
  await expect(page.locator('#modalOverlay')).toHaveClass(/active/);
  expect(await page.evaluate(() => window.fake.toasts)).toContainEqual({message:'預約結果尚未確認，請先查看預約清單，確認後再重新送出',type:'warning'});
});

test('成功寫入後若日曆重讀出錯，仍保留預約成功結果', async ({page}) => {
  await page.evaluate(() => {
    loadBookingsFromFirebase = async () => { throw new Error('mock calendar read failure'); };
    window.firstSubmit = submitBooking(); window.fake.resolveSlots([]);
  });
  await expect(page.locator('#modalOverlay')).not.toHaveClass(/active/);
  expect(await page.evaluate(() => window.fake.commits)).toBe(1);
  expect(await page.evaluate(() => window.fake.toasts)).toContainEqual({message:'預約成功！',type:'success'});
  expect(await page.evaluate(() => window.fake.toasts.some(t => t.message.includes('預約失敗')))).toBe(false);
});
