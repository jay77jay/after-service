// 匯入時託運單號不同：舊單作廢／兩張都有寄。全部用假資料。執行：node tests/trkswap.e2e.cjs
const {open, checker, book, fs, path} = require('../../order-batcher/tests/lib.cjs');
const os = require('os'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'as-ts-'));
const H = ['建單時間','發送人名稱','訂單號碼','欄1','收貨人','收貨人電話','收貨地址','十碼貨號','備註','件數'];
const row = (at, seq, no, t, c = 'x', ph = '0911000001') => [at + ' 10:00:00', '測試', seq, no, '測' + no.slice(-1), ph, '台北市測試路1號', t, c, '1'];
const OLD = '2026-12-21', NEW = '2026-12-24', NO = i => 'AA0000000' + i;
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.as(), ev = (f, a) => p.evaluate(f, a); let k = 0;
  const reset = () => ev(() => { DB.cases = []; DB.projects = [{id:'P1', name:'測試', kind:'project', client:'測試', sender:'測試', createdAt:nowIso(), orderCount:0}]; ORDERS = {P1:{}}; rebuildIndex(); saveMain(); renderAll(); });
  const imp = async (rows, btn, before) => { const b = fs.readFileSync(book(path.join(TMP, `f${k++}.xlsx`), [['S', [H, ...rows]]])).toString('base64'); await ev(() => { $('impProj').value = 'P1'; });
    const run = ev(async b => { const u = Uint8Array.from(atob(b), c => c.charCodeAt(0)); await importMaster([new File([u], 'a.xlsx')]); return $('impOut').textContent; }, b); let asked = false;
    if(btn != null){ await p.waitForSelector('dialog.ask', {timeout:5000}); asked = await p.locator('dialog.ask').innerText(); if(before) await before(); await p.click(`dialog.ask button[data-v="${btn}"]`); }
    return {out:await run, asked}; };
  const O = i => ev(no => { const o = ORDERS.P1[no]; return {t:o.tracking, seq:o.seq, c:o.contents, phone:o.phone, red:!!reshipStop('P1', no, orderWho(o)), h:o.history || [], find:(findTrack(o.tracking)||{}).orderNo}; }, NO(i));
  const find = t => ev(t => (findTrack(t)||{}).orderNo || '', t);
  await reset(); await imp([row(OLD, 1, NO(1), '3504340001'), row(OLD, 2, NO(2), '3504340002'), row(OLD, 3, NO(3), '3504340003')]);
  // 不確定 → 整份不動
  let r = await imp([row(NEW, 11, NO(1), '3504340011', 'y'), row(NEW, 4, NO(4), '3504340004')], '');
  ok('先停下來問，列出新舊單號', /有 1 張訂單的託運單號不一樣/.test(r.asked) && /3504340001/.test(r.asked) && /3504340011/.test(r.asked), r.asked);
  ok('選不確定：整份沒匯入', /沒有匯入/.test(r.out) && await ev(() => Object.keys(ORDERS.P1).length === 3) && (await O(1)).t === '3504340001');
  // 作廢，其中一張取消勾選＝補寄
  r = await imp([row(NEW, 11, NO(1), '3504340011', 'y', '0922000009'), row(NEW, 12, NO(2), '3504340012', 'y'), row(OLD, 3, NO(3), '3504340003')], 'void', async () => { await p.screenshot({path:process.env.SHOT || path.join(TMP, 's.png')}); await p.locator('dialog.ask input[data-i="1"]').uncheck(); });
  let a = await O(1), b = await O(2), c = await O(3);
  ok('作廢：主單號、單序、內容、電話都換新的', a.t === '3504340011' && a.seq === '11' && a.c === 'y' && a.phone === '0922000009' && a.find === NO(1), a);
  ok('作廢：沒有紅字、舊單號查不到、歷程有留', !a.red && !await find('3504340001') && a.h.some(h => /舊單作廢/.test(h.field) && h.old === '3504340001'), a);
  ok('取消勾選的當補寄：兩個單號都查得到、有紅字', b.t === '3504340002' && b.red && await find('3504340012') === NO(2), b);
  ok('單號沒變的不受影響', c.t === '3504340003' && !c.red);
  // 再匯入同一份：不再問
  r = await imp([row(NEW, 11, NO(1), '3504340011', 'y'), row(NEW, 12, NO(2), '3504340012', 'y')]); ok('同一份再匯入：不再問', (await O(1)).t === '3504340011' && (await O(2)).t === '3504340002');
  // 不小心匯入舊檔
  r = await imp([row(OLD, 1, NO(1), '3504340001')]); a = await O(1); ok('又匯入舊檔：作廢的略過，不會變回來', /1 筆是已經作廢的舊單號/.test(r.out) && a.t === '3504340011' && a.seq === '11' && !a.red, r.out);
  // 舊版留下的補寄紀錄（沒問過）→ 會問一次，可改成作廢
  await ev(no => { ORDERS.P1[no].history = [{t:'2026-12-24 10:00', field:'另一筆託運單', old:'', new:'3504340013', file:'x'}]; rebuildIndex(); }, NO(3));
  await imp([row(NEW, 13, NO(3), '3504340013', 'z')], 'void'); c = await O(3); ok('以前被當成補寄的，重新匯入可改成作廢', c.t === '3504340013' && c.seq === '13' && !c.red && !c.h.some(h => h.field === '另一筆託運單'), c);
  // 新專案第一次匯入，檔案裡新舊兩張都在；舊的列在後面也分得出來
  await reset(); await imp([row(OLD, 1, NO(1), '3504340001'), row(NEW, 11, NO(1), '3504340011', 'y'), row(NEW, 12, NO(2), '3504340012', 'y'), row(OLD, 2, NO(2), '3504340002')], 'void'); a = await O(1); b = await O(2);
  ok('同一份檔案新舊都在：都認新的那張', a.t === '3504340011' && a.seq === '11' && b.t === '3504340012' && b.seq === '12' && !a.red && !b.red && !await find('3504340002'), {a, b});
  // 兩張都有寄
  await reset(); await imp([row(OLD, 1, NO(1), '3504340001')]); await imp([row(NEW, 11, NO(1), '3504340011')], 'both'); a = await O(1); ok('兩張都有寄：跟以前一樣', a.t === '3504340001' && a.red && await find('3504340011') === NO(1));
  // 案件裡登記過的補寄單號不用問
  await reset(); await imp([row(OLD, 1, NO(1), '3504340001')]); await ev(no => { const c = makeCase({pid:'P1', orderNo:no, type:'再寄一次'}); c.tasks[0].tracking = '3504340011'; c.tasks[0].state = '已寄出'; DB.cases.push(c); }, NO(1));
  await imp([row(NEW, 11, NO(1), '3504340011')]); ok('案件已登記的補寄單號：不問', (await O(1)).t === '3504340001');
  // 阿空又送來作廢的舊單號
  await reset(); await imp([row(OLD, 1, NO(1), '3504340001')]); await imp([row(NEW, 11, NO(1), '3504340011')], 'void');
  await ev(no => { DB.projects[0].obIds = ['OB1']; obOrders({kind:'orders', mode:'project', obPid:'OB1', obName:'測試', client:'測試', rows:[{orderNo:no, tracking:'3504340001', name:'測1', phone:'0911000001'}]}); }, NO(1));
  ok('阿空送來作廢的舊單號：不會加回來', await ev(no => Object.values(ORDERS).every(O => !O[no] || !(O[no].history||[]).some(h => h.field === '另一筆託運單')) && ORDERS.P1[no].tracking === '3504340011', NO(1)));
  // 阿空傳來、又匯入過檔案的訂單：已是新單號，再匯入含舊單的檔 → 舊的作廢，新的不能被換掉
  await reset(); await ev(no => { ORDERS.P1[no] = {orderNo:no, seq:'11', name:'測1', phone:'0911000001', address:'台北市測試路1號', tracking:'', contents:'', createdAt:nowIso(), fromOB:true, station:{}, history:[]}; rebuildIndex(); }, NO(1));
  await imp([row(NEW, 11, NO(1), '3504340011', 'y')]); await ev(no => { ORDERS.P1[no].history.push({t:'2026-12-21 10:00', field:'另一筆託運單', old:'', new:'3504340001', file:'x'}); rebuildIndex(); }, NO(1));
  r = await imp([row(OLD, 1, NO(1), '3504340001'), row(NEW, 11, NO(1), '3504340011', 'y')], 'void'); a = await O(1);
  ok('阿空傳來的訂單：再匯入含舊單的檔，留新單號、紅字消失', a.t === '3504340011' && a.seq === '11' && !a.red && !await find('3504340001'), a);
  await reset(); await imp([row(OLD, 1, NO(1), '3504340001')]); await imp([row(NEW, 11, NO(1), '3504340011')], 'void');
  await p.waitForTimeout(500); await p.reload(); await p.waitForFunction(() => BASE.settings != null); await p.waitForTimeout(400); ok('重新整理後還在', (await O(1)).t === '3504340011');
  ok('沒有程式錯誤', !T.errs.length, T.errs); end();
})().catch(e => { console.log(e); process.exit(1); });
