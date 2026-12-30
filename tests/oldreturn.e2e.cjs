// 換貨舊品（來回件回程標籤兩個條碼）＋照情況帶路。全部假資料。執行：node tests/oldreturn.e2e.cjs
const {open, checker, fs, path} = require('../../order-batcher/tests/lib.cjs');
const os = require('os'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'as-old-'));
(async () => {
  const T = await open(), {ok, end} = checker();
  await T.ctx.route('http://localhost/**', r => r.fulfill({contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(__dirname, '..', 'index.html'))}));
  const p = await T.ctx.newPage(); p.on('pageerror', e => T.errs.push(e.message)); p.on('dialog', d => d.accept()); await p.goto('http://localhost/after-service/'); await p.waitForFunction(() => BASE.settings != null);
  const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms), bar = () => p.locator('#rsMsgBar').innerText();
  await ev(() => { DB.projects.push({id: 'P1', name: '測試專案', kind: 'project', client: '測試廠商', sender: '測試廠商', createdAt: nowIso(), orderCount: 0}); ORDERS.P1 = {};
    for(let i = 1; i <= 8; i++) ORDERS.P1['AA' + i] = {orderNo: 'AA' + i, seq: String(i), name: '客人' + i, phone: '091100000' + i, address: '台北市測試路' + i + '號', tracking: '350000000' + i, contents: '商品×1', createdAt: nowIso(), station: {}, history: []};
    const mk = (n, type, tasks, calls) => { const c = makeCase({pid: 'P1', orderNo: 'AA' + n, type, typeLabel: type, receivedAt: today(), tasks: []}); (tasks || []).forEach(k => { const t = newTask(c, k); c.tasks.push(t); }); if(calls) addCall(c, {date: today(), hold: addDays(today(), 2), reason: calls, tracking: '350000000' + n}); DB.cases.push(c); return c; };
    mk(1, '配送異常', [], '其他'); const c2 = mk(2, '換貨', ['來回件']); Object.assign(c2.tasks[0], {tracking: '3600000002', state: '已寄出'}); mk(4, '配送異常', [], '聯繫不上收件人'); mk(5, '配送異常', [], '其他'); mk(6, '換貨', ['收回']);
    rebuildIndex(); saveOrders('P1'); saveMain(); renderAll(); gotoTab('ret'); }); await wait(300);
  const scan = async v => { await p.fill('#rsIn', v); await p.press('#rsIn', 'Enter'); await wait(150); return bar(); };
  const row = n => ev(n => { const r = RS.rows.find(r => r.no === n); return r && {k: rsEval(r).k, ret: r.ret || ''}; }, n), cs = n => ev(n => DB.cases.filter(c => c.orderNo === n), n);
  // 使用者的實際情形：只有來電、沒有來回件任務
  let m = await scan('3500000001'); ok('像換貨的先問，不直接登記', /客人寄回的舊品/.test(m) && (await row('3500000001')).k === 'ask', m); ok('沒選之前不能建立', await p.isDisabled('#rsGo')); await p.screenshot({path: path.join(TMP, 'ask.png')});
  await p.click('#rsOk button:has-text("客人寄回的舊品")'); await wait(200); ok('游標跳到回程單號', await ev(() => !!document.activeElement.dataset.ret));
  await p.keyboard.type('3500000001'); await p.keyboard.press('Enter'); await wait(150); ok('回程刷成上面的條碼：擋下', /當初寄出的單號/.test(await bar()) && !(await row('3500000001')).ret, await bar());
  await p.keyboard.type('350-000-0003'); await p.keyboard.press('Enter'); await wait(150); ok('刷到別張單的單號：擋下', /已經是 AA3/.test(await bar()), await bar());
  await p.keyboard.type('230-000-0001'); await p.keyboard.press('Enter'); await wait(150); ok('回程單號記好、游標回到刷條碼', (await row('3500000001')).ret === '2300000001' && await ev(() => document.activeElement.id === 'rsIn')); await p.screenshot({path: path.join(TMP, 'old.png')});
  ok('同一個回程條碼再刷：知道刷過了', /已經刷過/.test(await scan('2300000001')));
  await p.click('#rsGo'); await wait(400); let c = await cs('AA1'), t = c[0].tasks[0];
  ok('併入原案件、補上來回件、已收回、不再扣庫存', c.length === 1 && t.kind === '來回件' && t.state === '已收回' && t.tracking === '3500000001' && t.retTracking === '2300000001' && t.retDate && t.sgOutAt === 'skip' && !c[0].returnedToWh, JSON.stringify(c));
  ok('來電不用再追', await ev(() => !callStage(DB.cases.find(c => c.orderNo === 'AA1')))); ok('再刷兩個條碼都知道登記過', /登記過/.test(await scan('3500000001')) && /登記過/.test(await scan('2300000001'))); await ev(() => rsUpdate(S => { S.rows = []; }));
  // 先刷下面的大條碼
  m = await scan('2300000002'); ok('只刷大條碼：待查並提示刷上面', /小條碼/.test(m), m); await p.fill('[data-link]', '2300000002'); await p.press('[data-link]', 'Enter'); await wait(150); ok('接回時刷到同一個：擋下', /同一個條碼/.test(await bar()));
  await p.fill('[data-link]', '3600000002'); await p.press('[data-link]', 'Enter'); await wait(200); ok('接回來回件', (await row('3600000002')).k === 'old', JSON.stringify(await row('3600000002'))); await p.click('#rsGo'); await wait(400);
  c = await cs('AA2'); ok('記在原本的來回件任務', c.length === 1 && c[0].tasks.length === 1 && c[0].tasks[0].retTracking === '2300000002' && c[0].tasks[0].state === '已收回' && !c[0].tasks[0].sgOutAt, JSON.stringify(c[0].tasks));
  // 一般寄不到退回不受影響
  m = await scan('3500000003'); ok('一般退回：不問', (await row('3500000003')).k === 'back' && /寄不到退回/.test(m), m); await scan('3500000004'); ok('來電是聯繫不上：照一般退回', (await row('3500000004')).k === 'back');
  await p.click('#rsGo'); await wait(400); ok('登記包裹已退回倉庫', (await cs('AA3'))[0].returnedToWh && (await cs('AA4'))[0].returnedToWh);
  await scan('3500000005'); await p.click('#rsOk button:has-text("寄不到退回")'); await wait(150); await p.click('#rsGo'); await wait(400); ok('選寄不到退回：照一般流程', !!(await cs('AA5'))[0].returnedToWh && !(await cs('AA5'))[0].tasks.length);
  await scan('3500000006'); await p.click('#rsOk button:has-text("客人寄回的舊品")'); await wait(150); await p.fill('[data-ret]', '2300000006'); await p.click('#rsGo'); await wait(500); c = await cs('AA6'); ok('收回任務：沒按 Enter 直接按建立也有存到', c[0].tasks.length === 1 && c[0].tasks[0].state === '已收回' && c[0].tasks[0].tracking === '2300000006', JSON.stringify(c[0].tasks));
  await scan('3500000007'); await p.click('#rsOk button:has-text("其實是客人寄回的舊品")'); await wait(150); await p.click('#rsGo'); await wait(400); c = await cs('AA7'); ok('沒案件、沒回程單號也能登記', c.length === 1 && c[0].type === '換貨' && c[0].tasks[0].state === '已收回');
  // 來電面板
  const id = await ev(() => { const c = makeCase({pid: 'P1', orderNo: 'AA8', type: '配送異常', typeLabel: '配送異常', receivedAt: today(), tasks: []}); addCall(c, {reason: '其他', hold: addDays(today(), 2), tracking: '3500000008'}); DB.cases.push(c); saveMain(); renderAll(); openCase(c.id); return c.id; });
  await p.click('.callbox button:has-text("其實是換貨舊品回來了")'); ok('帶入寄出單號', await p.inputValue('dialog.ask [data-g="out"]') === '3500000008'); await p.fill('dialog.ask [data-g="ret"]', '3500000008'); await p.click('dialog.ask [data-v="ok"]'); ok('回程填錯：擋下', /上面的小條碼/.test(await p.locator('dialog.ask').innerText()) && await p.isVisible('dialog.ask')); await p.screenshot({path: path.join(TMP, 'call.png')});
  await p.fill('dialog.ask [data-g="ret"]', '230-000-0008'); await p.click('dialog.ask [data-v="ok"]'); await wait(400); ok('來電案件一次處理完', await ev(id => { const c = getCase(id); return !callStage(c) && c.tasks.length === 1 && c.tasks[0].retTracking === '2300000008' && !/AA8/.test($('callBox').innerText); }, id));
  await p.reload(); await p.waitForFunction(() => BASE.settings != null); await wait(300); ok('重新整理後都在', await ev(() => DB.cases.filter(c => (c.tasks || []).some(t => t.state === '已收回')).length) === 5);
  // 導引
  const before = await ev(() => JSON.stringify(DB.cases)); await p.click('#gdBtn'); await p.screenshot({path: path.join(TMP, 'menu.png')}); ok('導引選單 8 種情況', await p.locator('.gdList button').count() === 8); await p.keyboard.press('Escape');
  const miss = []; for(const g of await ev(() => GUIDES.map(g => ({id: g.id, n: g.s.length})))){ await p.click('#gdBtn'); await p.click(`.gdList [data-v="${g.id}"]`); for(let i = 0; i < g.n; i++){ const x = await ev(() => { const [tab, el] = GD.g.s[GD.i]; return {tab, el, on: document.querySelectorAll('.gdOn').length, cur: document.querySelector('#tabs .on').dataset.t}; });
      if(x.el && !x.on && x.el !== '#callBox' || x.tab && x.cur !== x.tab) miss.push(g.id + i + JSON.stringify(x)); if(g.id === 'old' && i === 1){ await wait(500); await p.screenshot({path: path.join(TMP, 'guide.png')}); } await p.click('#gdBar button.p'); } if(await p.locator('#gdBar').count()) miss.push(g.id + ' 沒收起'); }
  ok('每一步都指得到地方、走完會收起', !miss.length, miss.join('\n')); ok('導引不會改資料', before === await ev(() => JSON.stringify(DB.cases)));
  await p.setViewportSize({width: 390, height: 800}); await p.click('#gdBtn'); await p.click('.gdList [data-v="back"]'); await wait(500); await p.screenshot({path: path.join(TMP, 'phone.png')});
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); console.log(TMP); await T.browser.close(); end();
})().catch(e => { console.log('Error', e.stack.slice(0, 900)); process.exit(1); });
