import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync('functions/index.js', 'utf8');
const pushSource = source.match(/async function pushFlexToUser\([\s\S]*?\n\}\r?\n/)[0];
const start = source.indexOf('exports.scheduledReminder = onSchedule(');
const end = source.indexOf('\n// ==========================================================================', start);
const schedulerSource = source.slice(start, end);

function makeHarness({ outcomes = [], existing = [], bindings = {} } = {}) {
  const writes = [];
  const calls = [];
  const docs = outcomes.map((_, i) => ({ id: `booking-${i}`, data: () => ({ date:'2026/12/11', room:'測試教室', periods:['period1'], deviceId:`device-${i}` }) }));
  const snapshot = { docs };
  let next = 0;
  class Client {
    async pushMessage() {
      const n = next++;
      calls.push(n);
      if (!outcomes[n]) throw new Error('模擬 LINE 拒絕');
    }
  }
  const db = { collection(name) {
    if (name === 'bookings') return { where: () => ({ get: async () => snapshot }) };
    if (name === 'sentReminders') return { doc: id => ({
      get: async () => ({ exists: existing.includes(id) }),
      set: async value => { writes.push({ id, value }); },
    }) };
    throw new Error(`unexpected collection ${name}`);
  } };
  const context = {
    exports:{}, db, line:{ messagingApi:{ MessagingApiClient:Client } },
    logger:{ info:vi.fn(), error:vi.fn() },
    LINE_ACCESS_TOKEN:{value:()=> 'test'},
    admin:{firestore:{FieldValue:{serverTimestamp:()=> 'now'},Timestamp:{fromMillis:()=> 'expiry'}}},
    onSchedule:(_opts,handler)=>handler,
    getBoundLineUserId:async id=>bindings[id] === false ? null : `test-${id}`,
    parsePeriodDateTime:()=>new Date(Date.now()+30*60000),
    createReminderFlexMessage:()=>({type:'flex'}),
    Date,
  };
  vm.createContext(context);
  vm.runInContext(pushSource+'\n'+schedulerSource, context);
  return { run:()=>context.exports.scheduledReminder({}), writes, calls, logger:context.logger };
}

describe('LINE 預約前提醒', () => {
  it('推送成功才寫入已送出紀錄', async () => {
    const h=makeHarness({outcomes:[true]}); await h.run();
    expect(h.calls).toHaveLength(1); expect(h.writes.map(x=>x.id)).toEqual(['booking-0_30min']);
  });
  it('推送失敗不寫入已送出紀錄，後續預約仍正常處理', async () => {
    const h=makeHarness({outcomes:[false,true]}); await h.run();
    expect(h.calls).toHaveLength(2); expect(h.writes.map(x=>x.id)).toEqual(['booking-1_30min']);
    expect(h.logger.error).toHaveBeenCalled();
  });
  it('失敗後下次掃描可再嘗試並在成功後記錄', async () => {
    const h=makeHarness({outcomes:[false]}); await h.run(); expect(h.writes).toHaveLength(0);
    const retry=makeHarness({outcomes:[true]}); await retry.run(); expect(retry.writes).toHaveLength(1);
  });
  it('已記錄的提醒不重複送出，未綁定 LINE 不寫入紀錄', async () => {
    const h=makeHarness({outcomes:[true,true], existing:['booking-0_30min'], bindings:{'device-1':false}}); await h.run();
    expect(h.calls).toHaveLength(0); expect(h.writes).toHaveLength(0);
  });
});
