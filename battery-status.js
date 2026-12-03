(() => {
    const carts = {
        '三年級IPAD車(28台)': ['STU3', 28],
        '四年級IPAD車(28台)': ['STU4', 28],
        '五年級IPAD車(28台)': ['STU5', 28],
        '六年級IPAD車(29台)': ['STU6', 29]
    };
    const source = 'https://cagoooo.github.io/ipad-battery-monitor/';
    const svgNs = 'http://www.w3.org/2000/svg';
    const requests = new Map();

    const formatFullTime = value => {
        const date = new Date(value);
        return value && Number.isFinite(date.getTime())
            ? date.toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false })
            : '未知';
    };

    const formatShortTime = value => {
        const date = new Date(value);
        if (!value || !Number.isFinite(date.getTime())) return '未知';
        return date.toLocaleString('zh-TW', {
            timeZone: 'Asia/Taipei',
            month: 'numeric',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
        });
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
            return {
                slot: d.slot,
                battery: valid ? d.battery : null,
                reportedAt: d.reportedAt,
                stale,
                level: stale || !valid ? 'unknown' : d.battery < critical ? 'critical' : d.battery < low ? 'low' : 'ok'
            };
        }).sort((a, b) => (a.slot ?? 9999) - (b.slot ?? 9999));

        const lowDevices = devices.filter(d => d.level === 'low' || d.level === 'critical');
        const criticalCount = devices.filter(d => d.level === 'critical').length;
        const unknownCount = devices.filter(d => d.level === 'unknown').length;
        const generatedMs = Date.parse(data.generatedAt);

        return {
            devices,
            lowDevices,
            criticalCount,
            unknownCount,
            expected,
            low,
            critical,
            staleHours: hours,
            generatedAt: data.generatedAt,
            oldSnapshot: !Number.isFinite(generatedMs) || now - generatedMs > 2 * 3600000 || generatedMs > now + 300000
        };
    }

    function add(parent, tag, text, cls) {
        const el = document.createElement(tag);
        if (cls) el.className = cls;
        if (text != null) el.textContent = text;
        parent.appendChild(el);
        return el;
    }

    function createSvgIcon(viewBox, width, height, cls, shapes) {
        const svg = document.createElementNS(svgNs, 'svg');
        svg.setAttribute('viewBox', viewBox);
        svg.setAttribute('width', String(width));
        svg.setAttribute('height', String(height));
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        if (cls) svg.setAttribute('class', cls);
        shapes.forEach(([tag, attrs]) => {
            const node = document.createElementNS(svgNs, tag);
            Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
            svg.appendChild(node);
        });
        return svg;
    }

    function createMonitorButton() {
        const link = document.createElement('a');
        link.className = 'battery-monitor-btn';
        link.href = source;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.title = '另開新分頁前往 iPad 電量監控站查看每台詳細電量';

        const batteryIcon = createSvgIcon('0 0 24 24', 16, 16, 'battery-monitor-btn__icon', [
            ['rect', { x: 2, y: 7, width: 16, height: 10, rx: 2, ry: 2 }],
            ['line', { x1: 22, y1: 11, x2: 22, y2: 13 }],
            ['line', { x1: 6, y1: 11, x2: 6, y2: 13 }],
            ['line', { x1: 10, y1: 11, x2: 10, y2: 13 }]
        ]);
        const label = document.createElement('span');
        label.className = 'battery-monitor-btn__label';
        label.textContent = '前往 iPad 電量監控站';

        const arrowIcon = createSvgIcon('0 0 24 24', 14, 14, 'battery-monitor-btn__arrow', [
            ['path', { d: 'M7 17L17 7' }],
            ['polyline', { points: '8 7 17 7 17 16' }]
        ]);

        link.append(batteryIcon, label, arrowIcon);
        return link;
    }

    function setPanelVariant(panel, variant) {
        panel.classList.remove(
            'battery-panel--ok',
            'battery-panel--warning',
            'battery-panel--critical',
            'battery-panel--muted'
        );
        panel.classList.add(`battery-panel--${variant}`);
    }

    function addCardHeading(panel, room) {
        const heading = add(panel, 'div', null, 'battery-card-heading');
        add(heading, 'span', '', 'battery-pixel-icon').setAttribute('aria-hidden', 'true');
        const title = add(heading, 'div', null, 'battery-card-heading__text');
        add(title, 'span', '平板車電量情報', 'battery-card-kicker');
        add(title, 'strong', room ? room.replace(/IPAD車\(\d+台\)/i, '平板車') : '平板車狀態', 'battery-card-title');
        add(heading, 'span', '電量狀態', 'battery-card-tag');
    }

    function render(panel, result, room = '') {
        panel.replaceChildren();
        const { devices, expected, low, critical, staleHours } = result;
        const lowDevices = Array.isArray(result.lowDevices)
            ? result.lowDevices
            : devices.filter(d => d.level === 'low' || d.level === 'critical');
        const criticalCount = typeof result.criticalCount === 'number'
            ? result.criticalCount
            : lowDevices.filter(d => d.level === 'critical').length;
        const unknownCount = typeof result.unknownCount === 'number'
            ? result.unknownCount
            : devices.filter(d => d.level === 'unknown').length;

        const hasDevices = devices.length > 0;
        const hasLow = lowDevices.length > 0;
        const variant = !hasDevices
            ? 'muted'
            : criticalCount > 0
                ? 'critical'
                : (hasLow || unknownCount > 0 || result.oldSnapshot || devices.length !== expected)
                    ? 'warning'
                    : 'ok';
        setPanelVariant(panel, variant);

        addCardHeading(panel, room);
        const header = add(panel, 'div', null, 'battery-header');
        const info = add(header, 'div', null, 'battery-info');
        const titleRow = add(info, 'div', null, 'battery-title-row');

        const badgeText = !hasDevices
            ? '查無資料'
            : criticalCount > 0
                ? '急需充電'
                : hasLow
                    ? '低電量提醒'
                    : (unknownCount > 0 || result.oldSnapshot || devices.length !== expected)
                        ? '資料待確認'
                        : '電量正常';
        add(titleRow, 'span', badgeText, `battery-badge battery-badge--${variant}`);

        let headlineText;
        if (!hasDevices) {
            headlineText = '目前找不到這台平板車的電量資料';
        } else if (!hasLow) {
            headlineText = unknownCount > 0
                ? `共 ${devices.length} 台，${unknownCount} 台資料過舊或未回報`
                : `共 ${devices.length} 台，已回報電量皆為 ${low}% 以上`;
        } else if (criticalCount > 0) {
            headlineText = `有 ${lowDevices.length} 台低於 ${low}%（含 ${criticalCount} 台低於 ${critical}%）`;
        } else {
            headlineText = `有 ${lowDevices.length} 台低於 ${low}%`;
        }
        add(titleRow, 'strong', headlineText, 'battery-headline');

        const metaParts = [`更新 ${formatShortTime(result.generatedAt)}`];
        if (result.oldSnapshot) metaParts.push('資料超過 2 小時，請留意');
        if (hasDevices && devices.length !== expected) {
            metaParts.push(`系統列 ${expected} 台`);
        }
        if (hasLow && unknownCount > 0) {
            metaParts.push(`另有 ${unknownCount} 台過舊或未回報`);
        }
        const meta = add(info, 'p', metaParts.join(' · '), result.oldSnapshot ? 'battery-meta battery-meta--warn' : 'battery-meta');
        meta.title = `資料彙整：${formatFullTime(result.generatedAt)}（超過 ${staleHours} 小時標為舊資料）`;

        const actions = add(header, 'div', null, 'battery-actions');
        actions.appendChild(createMonitorButton());

        if (hasLow) {
            const lowSection = add(panel, 'div', null, 'battery-low-section');
            add(lowSection, 'span', '低電量機台：', 'battery-low-label');
            const chipList = add(lowSection, 'div', null, 'battery-low-list');
            lowDevices.forEach(d => {
                const chip = add(chipList, 'span', null, `battery-chip battery-chip--${d.level}`);
                const slotText = d.slot != null ? `${d.slot} 號` : '未編號';
                add(chip, 'span', slotText, 'battery-chip__slot');
                add(chip, 'strong', `${d.battery}%`, 'battery-chip__pct');
                chip.title = `${slotText}平板電量 ${d.battery}%（回報 ${formatFullTime(d.reportedAt)}）`;
            });
        }
    }

    function renderCompactState(panel, badgeText, messageText, room = '') {
        panel.replaceChildren();
        setPanelVariant(panel, 'muted');
        addCardHeading(panel, room);
        const header = add(panel, 'div', null, 'battery-header');
        const info = add(header, 'div', null, 'battery-info');
        const titleRow = add(info, 'div', null, 'battery-title-row');
        add(titleRow, 'span', badgeText, 'battery-badge battery-badge--muted');
        add(titleRow, 'strong', messageText, 'battery-headline');
        const actions = add(header, 'div', null, 'battery-actions');
        actions.appendChild(createMonitorButton());
    }

    async function update(id, room) {
        const panel = document.getElementById(id);
        if (!panel) return;
        const request = (requests.get(id) || 0) + 1;
        requests.set(id, request);
        const cart = carts[room];
        if (!cart) {
            panel.hidden = true;
            panel.replaceChildren();
            return;
        }
        panel.hidden = false;
        renderCompactState(panel, '讀取中', '正在讀取這台平板車的電量…', room);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        try {
            const response = await fetch(`${source}data.json?t=${Date.now()}`, {
                cache: 'no-store',
                signal: controller.signal
            });
            if (!response.ok) throw new Error('讀取失敗');
            const data = await response.json();
            if (requests.get(id) === request) render(panel, describe(data, ...cart), room);
        } catch (error) {
            if (requests.get(id) !== request) return;
            renderCompactState(panel, '暫無連線', '目前無法讀取電量資料，仍可正常預約', room);
        } finally {
            clearTimeout(timer);
        }
    }

    if (typeof window !== 'undefined') window.batteryStatus = { update };
    if (typeof module !== 'undefined') module.exports = { describe, render };
})();
