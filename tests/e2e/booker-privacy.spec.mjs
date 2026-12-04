import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
    await page.route('**/sw.js*', route => route.abort());
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof renderCalendar === 'function' && typeof maskBookerName === 'function');
});

test('前台週曆、月曆、詳情、節次勾選、搜尋與統計皆去識別化且不洩漏原名', async ({ page }) => {
    await page.evaluate(() => {
        const room = document.getElementById('roomSelect').value;
        const today = new Date();
        const dateStr = formatDate(today);
        const sampleBookings = [
            { id: 'b1', date: dateStr, room, periods: ['period1'], booker: '黃大楊', reason: '自然課實驗', deviceId: 'other-device-1' },
            { id: 'b2', date: dateStr, room, periods: ['period2'], booker: '陳美玲', reason: '班級閱讀', deviceId: 'other-device-2' },
            { id: 'b3', date: dateStr, room, periods: ['period3'], booker: '教務處', reason: '學年會議', deviceId: 'other-device-3' },
        ];

        // 注入隔離假資料並渲染週曆
        bookings = sampleBookings;
        viewMode = 'week';
        currentWeekStart = getMonday(today);
        renderCalendar();

        // 打開第一筆詳情彈窗
        showBookingDetail(sampleBookings[0], PERIODS.find(p => p.id === 'period1'));

        // 渲染預約彈窗節次勾選框
        renderPeriodCheckboxes(dateStr, []);

        // 渲染統計彈窗預約者長條圖（驗證同名遮罩的兩位老師分開計數、顯示各自遮罩名）
        renderBookerBarChart({ '黃大楊': 5, '黃小楊': 3, '陳美玲': 2 });

        // 渲染搜尋結果（以原全名搜尋也不得在畫面露出中間字）
        renderSearchResults([sampleBookings[0]], '黃大楊', { scope: room });

        // 渲染月曆與 tooltip
        monthBookings = sampleBookings;
        viewMode = 'month';
        currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
        renderMonthCalendar();
        const monthCell = document.querySelector('#monthCalendarGrid .month-day.today');
        showMonthDayTooltip(monthCell, dateStr, [
            { fullPeriodName: '第一節', booker: '黃大楊' },
            { fullPeriodName: '第二節', booker: '陳美玲' },
        ]);
    });

    // 1. 週曆卡片
    const weekNames = await page.locator('#calendarGrid .booking-name').allTextContents();
    expect(weekNames).toEqual(['黃O楊', '陳O玲', '教務處']);
    await expect(page.locator('#calendarGrid')).not.toContainText('黃大楊');
    await expect(page.locator('#calendarGrid')).not.toContainText('陳美玲');

    // 2. 預約詳情彈窗
    await expect(page.locator('#deleteBookingInfo')).toContainText('黃O楊');
    await expect(page.locator('#deleteBookingInfo')).not.toContainText('黃大楊');

    // 3. 預約彈窗節次勾選框
    await expect(page.locator('#periodCheckboxes')).toContainText('(黃O楊)');
    await expect(page.locator('#periodCheckboxes')).toContainText('(陳O玲)');
    await expect(page.locator('#periodCheckboxes')).not.toContainText('黃大楊');
    const periodAria = await page.locator('#periodCheckboxes .period-checkbox[data-period-id="period1"]').getAttribute('aria-label');
    expect(periodAria).toContain('黃O楊');
    expect(periodAria).not.toContain('黃大楊');

    // 4. 統計長條圖（黃大楊與黃小楊分開顯示，各自遮罩）
    const barLabels = await page.locator('#bookerBarChart .bar-label').allTextContents();
    expect(barLabels).toEqual(['黃O楊', '黃O楊', '陳O玲']);
    await expect(page.locator('#bookerBarChart')).not.toContainText('黃大楊');
    await expect(page.locator('#bookerBarChart')).not.toContainText('黃小楊');

    // 5. 搜尋結果（搜原全名也不露出原全名）
    await expect(page.locator('#searchResultList')).toContainText('黃O楊');
    await expect(page.locator('#searchResultList')).not.toContainText('黃大楊');

    // 6. 月曆與 Tooltip
    const monthNames = await page.locator('#monthCalendarGrid .month-day.today .mb-booker').allTextContents();
    expect(monthNames).toEqual(['黃O楊', '陳O玲', '教務處']);
    const monthTitle = await page.locator('#monthCalendarGrid .month-day.today .month-booking-item').first().getAttribute('title');
    expect(monthTitle).toContain('黃O楊');
    expect(monthTitle).not.toContain('黃大楊');
    await expect(page.locator('.month-day-tooltip')).toContainText('黃O楊');
    await expect(page.locator('.month-day-tooltip')).toContainText('陳O玲');
    await expect(page.locator('.month-day-tooltip')).not.toContainText('黃大楊');
});

test('管理員登入後前台仍去識別化，但後台儀表板與管理員匯出保留完整姓名；訪客匯出與再預約不洩漏', async ({ page }) => {
    const result = await page.evaluate(async () => {
        const room = document.getElementById('roomSelect').value;
        const today = new Date();
        const dateStr = formatDate(today);
        const sample = [
            { id: 'b1', date: dateStr, room, periods: ['period1'], booker: '黃大楊', reason: '實驗課', deviceId: 'other-device' },
            { id: 'b2', date: dateStr, room, periods: ['period2'], booker: '陳美玲', reason: '閱讀課', deviceId: getDeviceId() },
        ];

        // 攔截 Blob 下載內容來檢查 CSV
        const exportedCsvs = [];
        const origBlob = window.Blob;
        window.Blob = function (parts, opts) {
            if (opts?.type?.includes('text/csv')) exportedCsvs.push(parts.join(''));
            return new origBlob(parts, opts);
        };
        const origCreateObjectURL = URL.createObjectURL;
        URL.createObjectURL = () => 'blob:mock';
        URL.revokeObjectURL = () => {};
        const origClick = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function () {};

        // 替身 Firestore 查詢
        const fakeSnap = {
            empty: false,
            size: sample.length,
            forEach: cb => sample.forEach(item => cb({ id: item.id, data: () => item })),
        };
        bookingsCollection.orderBy = () => ({
            where() { return this; },
            async get() { return fakeSnap; },
        });
        logSystemAction = () => {};
        showToast = () => {};

        // A. 未登入訪客匯出 CSV → 必須去識別化
        currentUser = null;
        exportSelectedRange = 'current';
        await executeExport(false);

        // A2. 未登入訪客點他人預約「再預約」不得把他人原名填進 #bookerName；點本機預約才可預填
        localStorage.removeItem('lastBookerName');
        waitForCalendarReady = async () => true;
        openBookingModal = async () => {};
        await quickRebook(sample[0]);
        await new Promise(r => setTimeout(r, 20));
        const otherRebookName = document.getElementById('bookerName').value;
        await quickRebook(sample[1]);
        await new Promise(r => setTimeout(r, 20));
        const ownRebookName = document.getElementById('bookerName').value;

        // B. 管理員登入後：
        currentUser = { email: 'ipad@mail2.smes.tyc.edu.tw', isAnonymous: false };
        // 前台週曆仍顯示去識別化
        bookings = sample;
        viewMode = 'week';
        currentWeekStart = getMonday(today);
        renderCalendar();
        const adminFrontWeekText = document.getElementById('calendarGrid').textContent;

        // 管理員後台儀表板（即時場地狀態 + 最活躍使用者）保留完整姓名
        renderRoomStatus(sample, PERIODS.find(p => p.id === 'period1'));
        buildUserFrequency(sample);
        const adminDashboardRoomText = document.getElementById('dashboardRoomGrid').textContent;
        const adminDashboardFreqText = document.getElementById('userFrequencyChart').textContent;

        // 管理員匯出 CSV → 保留完整姓名
        await executeExport(false);

        // 還原
        window.Blob = origBlob;
        URL.createObjectURL = origCreateObjectURL;
        HTMLAnchorElement.prototype.click = origClick;

        return {
            guestCsv: exportedCsvs[0] || '',
            adminCsv: exportedCsvs[1] || '',
            otherRebookName,
            ownRebookName,
            adminFrontWeekText,
            adminDashboardRoomText,
            adminDashboardFreqText,
        };
    });

    // 訪客 CSV 不含完整姓名
    expect(result.guestCsv).toContain('黃O楊');
    expect(result.guestCsv).toContain('陳O玲');
    expect(result.guestCsv).not.toContain('黃大楊');
    expect(result.guestCsv).not.toContain('陳美玲');

    // 訪客點他人預約「再預約」不洩漏他人全名；點自己裝置預約則可保留預填
    expect(result.otherRebookName).toBe('');
    expect(result.ownRebookName).toBe('陳美玲');

    // 管理員前台仍去識別化
    expect(result.adminFrontWeekText).toContain('黃O楊');
    expect(result.adminFrontWeekText).not.toContain('黃大楊');

    // 管理員後台與管理員匯出保留原名
    expect(result.adminDashboardRoomText).toContain('黃大楊');
    expect(result.adminDashboardFreqText).toContain('黃大楊');
    expect(result.adminDashboardFreqText).toContain('陳美玲');
    expect(result.adminCsv).toContain('黃大楊');
    expect(result.adminCsv).toContain('陳美玲');
});
