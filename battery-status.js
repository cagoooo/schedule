(() => {
    const carts = {
        '三年級IPAD車(28台)': ['STU3', 28],
        '四年級IPAD車(28台)': ['STU4', 28],
        '五年級IPAD車(28台)': ['STU5', 28],
        '六年級IPAD車(29台)': ['STU6', 29]
    };
    const source = 'https://cagoooo.github.io/ipad-battery-monitor/';
    const requests = new Map();
    const time = value => {
        const date = new Date(value);
        return value && Number.isFinite(date.getTime()) ? date.toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false }) : '未知';
    };
    function describe(data, cart, expected, now = Date.now()) {
        if (!Array.isArray(data.devices)) throw new Error('資料格式錯誤');
        const hours = Number(data.thresholds?.staleHours) > 0 ? Number(data.thresholds.staleHours) : 72;
        const low = Number(data.thresholds?.low) > 0 ? Number(data.thresholds.low) : 50;
        const critical = Number(data.thresholds?.critical) > 0 ? Number(data.thresholds.critical) : 20;
        const devices = data.devices.filter(d => d.cart === cart).map(d => {
            const report = Date.parse(d.reportedAt);
            const stale = !Number.isFinite(report) || now - report > hours * 3600000 || report > now + 300000;
            const valid = typeof d.battery === 'number' && d.battery >= 0 && d.battery <= 100;
            return { slot: d.slot, battery: valid ? d.battery : null, reportedAt: d.reportedAt, stale, level: stale || !valid ? 'unknown' : d.battery < critical ? 'critical' : d.battery < low ? 'low' : 'ok' };
        }).sort((a, b) => (a.slot ?? 9999) - (b.slot ?? 9999));
        return { devices, expected, low, staleHours: hours, generatedAt: data.generatedAt, oldSnapshot: !Number.isFinite(Date.parse(data.generatedAt)) || now - Date.parse(data.generatedAt) > 2 * 3600000 || Date.parse(data.generatedAt) > now + 300000 };
    }
    function add(parent, tag, text, cls) {
        const el = document.createElement(tag);
        if (cls) el.className = cls;
        el.textContent = text;
        parent.appendChild(el);
        return el;
    }
    function render(panel, result) {
        panel.replaceChildren();
        const { devices, expected, low, staleHours } = result;
        add(panel, 'strong', '🔋 這台平板車的電量');
        if (!devices.length) add(panel, 'p', '目前找不到這台車的電量資料，請至電量系統確認。');
        else {
            const lowCount = devices.filter(d => d.level === 'low' || d.level === 'critical').length;
            const unknown = devices.filter(d => d.level === 'unknown').length;
            add(panel, 'p', `已找到 ${devices.length} 台（預約系統列 ${expected} 台）・低於 ${low}% ${lowCount} 台・資料過舊或無電量 ${unknown} 台`);
            if (devices.length !== expected) add(panel, 'p', '台數與預約系統不同，請確認設備清單。', 'battery-warning');
            const details = document.createElement('details');
            details.open = panel.id === 'modalBatteryStatus';
            add(details, 'summary', '查看每台平板電量與回報時間');
            const grid = document.createElement('div'); grid.className = 'battery-grid';
            devices.forEach(d => {
                const cell = add(grid, 'div', `${d.slot != null ? d.slot + ' 號' : '未編號'}：${d.battery == null ? '未知' : d.battery + '%'}${d.stale ? '（舊）' : ''}`, `battery-cell battery-${d.level}`);
                cell.title = `電量回報：${time(d.reportedAt)}${d.stale ? '（資料過舊或時間未知）' : ''}`;
                add(cell, 'small', `回報 ${time(d.reportedAt)}`);
            });
            details.appendChild(grid); panel.appendChild(details);
        }
        add(panel, 'p', `資料彙整：${time(result.generatedAt)}${result.oldSnapshot ? '（超過 2 小時或時間異常，請留意）' : ''}。電量為各平板上次回報，超過 ${staleHours} 小時標為舊資料。`, result.oldSnapshot ? 'battery-warning' : 'battery-note');
        const a = add(panel, 'a', '開啟電量監控站'); a.href = source; a.target = '_blank'; a.rel = 'noopener noreferrer';
    }
    async function update(id, room) {
        const panel = document.getElementById(id);
        if (!panel) return;
        const request = (requests.get(id) || 0) + 1; requests.set(id, request);
        const cart = carts[room];
        if (!cart) { panel.hidden = true; panel.replaceChildren(); return; }
        panel.hidden = false; panel.replaceChildren(); add(panel, 'p', '🔋 正在讀取這台平板車的電量…');
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        try {
            const response = await fetch(`${source}data.json?t=${Date.now()}`, { cache: 'no-store', signal: controller.signal });
            if (!response.ok) throw new Error('讀取失敗');
            const data = await response.json();
            if (requests.get(id) === request) render(panel, describe(data, ...cart));
        } catch (error) {
            if (requests.get(id) !== request) return;
            panel.replaceChildren(); add(panel, 'p', '🔋 目前無法讀取電量，仍可繼續預約。');
            const link = add(panel, 'a', '開啟電量監控站'); link.href = source; link.target = '_blank'; link.rel = 'noopener noreferrer';
        } finally { clearTimeout(timer); }
    }
    if (typeof window !== 'undefined') window.batteryStatus = { update };
    if (typeof module !== 'undefined') module.exports = { describe };
})();
