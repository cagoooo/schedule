import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

async function setupWeekBookings(page) {
    await page.route('**/sw.js*', route => route.abort());
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof renderCalendar === 'function' && typeof maskBookerName === 'function');
    await page.evaluate(() => {
        const room = document.getElementById('roomSelect').value;
        const today = new Date();
        const dateStr = formatDate(today);
        bookings = [
            { id: 'w1', date: dateStr, room, periods: ['morning'], booker: '歐陽小明', reason: '朝會' },
            { id: 'w2', date: dateStr, room, periods: ['period4'], booker: '黃大楊', reason: '自然課' },
            { id: 'w3', date: dateStr, room, periods: ['lunch'], booker: '林美靚', reason: '社團練習' },
            { id: 'w4', date: dateStr, room, periods: ['period5'], booker: '301 黃大楊老師', reason: '班級活動' },
        ];
        viewMode = 'week';
        currentWeekStart = getMonday(today);
        renderCalendar();
    });
}

for (const vp of [
    { label: '桌機 1280px', width: 1280, height: 800, expectHeaderBtn: true },
    { label: '平板 820px', width: 820, height: 1024, expectHeaderBtn: true },
    { label: '手機 390px', width: 390, height: 844, expectHeaderBtn: false },
]) {
    test(`週曆卡片與表頭在 ${vp.label} 不斷字、不重疊、不水平溢出`, async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await setupWeekBookings(page);

        const metrics = await page.evaluate((expectHeaderBtn) => {
            const todayCol = document.querySelector('#calendarGrid .calendar-day.today');
            const header = todayCol.querySelector('.day-header');
            const dayDate = header.querySelector('.day-date');
            const btnBook = header.querySelector('.btn-book');
            const headerMetrics = {
                dayDateHeight: dayDate.getBoundingClientRect().height,
                dayDateRight: dayDate.getBoundingClientRect().right,
                btnBookLeft: expectHeaderBtn ? btnBook.getBoundingClientRect().left : null,
                headerOverflow: header.scrollWidth > header.clientWidth + 1,
            };

            const cards = [...todayCol.querySelectorAll('.booking-card')].map(card => {
                const periodEl = card.querySelector('.booking-period');
                const nameEl = card.querySelector('.booking-name');
                const periodRect = periodEl.getBoundingClientRect();
                const nameRect = nameEl.getBoundingClientRect();
                const cardRect = card.getBoundingClientRect();
                return {
                    periodText: periodEl.textContent.trim(),
                    nameText: nameEl.textContent.trim(),
                    periodHeight: periodRect.height,
                    nameHeight: nameRect.height,
                    sameRow: Math.abs(periodRect.top - nameRect.top) < 8,
                    noOverlap: periodRect.right <= nameRect.left + 1 || nameRect.top >= periodRect.bottom - 1,
                    cardOverflow: card.scrollWidth > card.clientWidth + 1,
                    insideCard: nameRect.right <= cardRect.right + 1 && periodRect.right <= cardRect.right + 1,
                };
            });

            return { headerMetrics, cards };
        }, vp.expectHeaderBtn);

        // 表頭日期維持單行，且不與「+ 預約」貼邊重疊
        expect(metrics.headerMetrics.dayDateHeight).toBeLessThanOrEqual(28);
        expect(metrics.headerMetrics.headerOverflow).toBe(false);
        if (vp.expectHeaderBtn) {
            expect(metrics.headerMetrics.btnBookLeft - metrics.headerMetrics.dayDateRight).toBeGreaterThanOrEqual(4);
        }

        // 所有卡片的節次與姓名都必須維持單行（絕不出現 午餐/午\n休 或 林O\n靚），且不重疊不溢出
        expect(metrics.cards).toHaveLength(4);
        for (const c of metrics.cards) {
            expect(c.periodHeight, `${c.periodText} 不可折成兩行`).toBeLessThanOrEqual(26);
            expect(c.nameHeight, `${c.nameText} 不可折成兩行`).toBeLessThanOrEqual(26);
            expect(c.noOverlap, `${c.periodText} / ${c.nameText} 不可重疊`).toBe(true);
            expect(c.cardOverflow, `${c.periodText} 卡片不可水平溢出`).toBe(false);
            expect(c.insideCard, `${c.periodText} 文字不可超出卡片`).toBe(true);
        }

        // 標準 3～4 字姓名搭配「午餐/午休」「晨間/早會」應乾淨維持同一列左右對齊
        const lunchCard = metrics.cards.find(c => c.periodText === '午餐/午休');
        const morningCard = metrics.cards.find(c => c.periodText === '晨間/早會');
        expect(lunchCard.sameRow, '午餐/午休 + 林O靚 應同列顯示').toBe(true);
        expect(morningCard.sameRow, '晨間/早會 + 歐OO明 應同列顯示').toBe(true);
    });
}
