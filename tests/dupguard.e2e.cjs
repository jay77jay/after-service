// 第一批：防止重複建案、重複寄貨、單號查回原訂單。全部用假資料。執行：node tests/dupguard.e2e.cjs
// 另外可帶一份真實備份檔測相容性：node tests/dupguard.e2e.cjs "D:\...\備份.json"（只讀，不會寫回檔案）
const {open, checker, book, fs, path} = require('../../order-batcher/tests/lib.cjs');
const os = require('os'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'as-dup-'));
const HEAD = ['建單時間', '發送人名稱', '訂單號碼', '訂單編號', '收貨人', '收貨人電話', '收貨地址', '十碼貨號', '備註', '件數', '站所回報', '站所回報日期', '欄2'];
const row = (seq, no, name, phone, trk, st = '', res = '') => ['2026-12-01 10:00:00', '測試廠商', seq, no, name, phone, '台北市測試路' + seq + '號', trk, '商品×1', '1', st, st ? '12/20' : '', res];
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.as();
  const ev = (f, a) => p.evaluate(f, a), cases = no => ev(no => DB.cases.filter(c => c.orderNo === no).map(c => ({id:c.id, type:c.type, pid:c.pid, notes:c.notes, closed:c.closed, tasks:c.tasks.map(t => [t.kind, t.state, t.tracking])})), no);
  await ev(() => { [['P1', '專案甲'], ['P2', '專案乙']].forEach(([id, name]) => { DB.projects.push({id, name, kind:'project', client:'測試廠商', sender:'測試廠商', createdAt:nowIso(), orderCount:0}); ORDERS[id] = {}; }); saveMain(); renderAll(); });
  const imp = async (pid, name, rows) => { const f = book(path.join(TMP, name), [['S', [HEAD, ...rows]]]);
    await ev(pid => { $('impProj').value = pid; $('impStation').checked = true; }, pid);
    const b64 = fs.readFileSync(f).toString('base64');
    return ev(async ([b, n]) => { const u = Uint8Array.from(atob(b), c => c.charCodeAt(0)); await importMaster([new File([u], n)]); return $('impOut').textContent; }, [b64, name]); };
  await imp('P1', 'a.xlsx', [row(1, 'AA0001', '王小明', '0911000001', '388-744-1001'), row(2, 'AA0002', '李小華', '0911000002', '3887441002'), row(3, 'AA0003', '陳大文', '0911000003', '3887441003'), row(4, '10001', '甲客人', '0911000004', '3887441004'), row(5, 'AA0005', '林五', '0911000005', '3887441005'), row(6, 'AA0006', '周六', '0911000006', '3887441006')]);
  const add = async (no, type, req, btn) => { await ev(() => gotoTab('add')); await p.fill('#manOrder', no); await p.selectOption('#manType', type); await ev(r => { $('manReq').value = r; }, req);
    await p.click('button:has-text("新增並開啟")'); if(btn != null){ await p.waitForSelector('dialog.ask'); const t = await p.locator('dialog.ask').innerText(); await p.click(`dialog.ask button[data-v="${btn}"]`); await p.waitForTimeout(150); await ev(() => closeDrawer()); return t; }
    await p.waitForTimeout(150); const open = await p.locator('dialog.ask').count(); await ev(() => closeDrawer()); return open; };

  // --- 重複建案 ---
  ok('第一次建案不跳視窗', await add('AA0001', '換貨', '換 L 號') === 0);
  ok('未結案又建案：跳視窗', /還沒結案/.test(await add('AA0001', '收回', '順便收回贈品', 'merge')));
  let c = await cases('AA0001'); ok('併入後仍是一筆案件，新問題有留下', c.length === 1 && /順便收回贈品/.test(c[0].notes), JSON.stringify(c));
  await add('AA0001', '其他', 'x', ''); ok('按取消：什麼都沒動', (await cases('AA0001')).length === 1);
  await add('AA0001', '其他', '另一件事', 'new'); ok('可以改選另開新案', (await cases('AA0001')).length === 2);

  await add('AA0002', '換貨', '換尺寸'); await p.fill('#manOrder', 'AA0002'); await p.selectOption('#manType', '配送異常'); await p.click('button:has-text("新增並開啟")'); await p.click('dialog.ask button[data-v="merge"]'); await p.waitForTimeout(200);
  ok('配送異常併入換貨案件：直接出現來電表單，存得進去', await p.isVisible('text=儲存來電紀錄')); await p.click('text=儲存來電紀錄'); await p.waitForTimeout(200);
  ok('來電紀錄記在同一筆案件', await ev(() => { const a = DB.cases.filter(c => c.orderNo === 'AA0002'); const r = a.length === 1 && a[0].calls.length === 1; DB.cases = DB.cases.filter(c => c.orderNo !== 'AA0002'); closeDrawer(); return r; }));

  // --- 跨專案 ---
  await add('10001', '換貨', '甲的問題');
  await imp('P2', 'b.xlsx', [row(1, '10001', '乙客人', '0922000001', '3887442001', '收件人不在'), row(2, 'AA0002', '李小華', '0911000002', '3887442002')]);
  c = await cases('10001'); ok('跨專案撞號、不同人：不會併錯', c.length === 2 && c.some(x => x.pid === 'P2' && x.type === '配送異常'), JSON.stringify(c));
  await ev(() => { DB.cases.push(makeCase({pid:'P1', orderNo:'AA0002', type:'換貨', request:'甲專案的案件'})); saveMain(); });
  let out = await imp('P2', 'c.xlsx', [row(2, 'AA0002', '李小華', '0911000002', '3887442002', '電話聯絡不上')]);
  c = await cases('AA0002'); ok('匯入主檔站所回報：併入其他專案未結案案件', c.length === 1 && /電話聯絡不上/.test(c[0].notes) && /併入還沒結案的案件 1 筆/.test(out), out + JSON.stringify(c));
  await imp('P2', 'c.xlsx', [row(2, 'AA0002', '李小華', '0911000002', '3887442002', '電話聯絡不上')]);
  c = await cases('AA0002'); ok('同一份再匯入：不重複記', c.length === 1 && c[0].notes.split('電話聯絡不上').length === 2, c[0].notes);
  await imp('P2', 'c.xlsx', [row(2, 'AA0002', '李小華', '0911000002', '3887442002', '電話聯絡不上', '已送達')]);
  c = await cases('AA0002'); ok('併進換貨案件後站所寫「已送達」：不會把換貨結案', !c[0].closed && /已送達/.test(c[0].notes));

  // --- 貼上文字 ---
  const paste = async txt => { await ev(() => gotoTab('add')); await p.fill('#pasteTxt', txt); await ev(() => parsePaste()); };
  await paste('訂單編號：AA0003\n姓名：陳大文\n說明：少一件\n\n訂單編號：AA0003\n姓名：陳大文\n說明：地址也要改\n更改地址：新北市新路9號');
  ok('同一次貼上同訂單兩筆：第二筆預設併到第一筆', /這次匯入的第 1 筆/.test(await p.locator('#pvTbl').innerText()));
  await ev(() => commitPreview()); await p.waitForTimeout(200); c = await cases('AA0003'); ok('只建一筆案件，兩個問題都在', c.length === 1 && /地址也要改/.test(c[0].notes), JSON.stringify(c));
  await paste('訂單編號：AA0003\n姓名：陳大文\n說明：又說要換貨');
  ok('貼上時已有未結案：預設併入', await ev(() => PREVIEW[0].action === 'merge'));
  await paste('訂單編號：AA0003\n姓名：陳大文\n說明：地址也要改\n更改地址：新北市新路9號'); ok('併過的內容再貼一次：略過', await ev(() => PREVIEW[0].action === 'skip'), await ev(() => PREVIEW[0].action)); await ev(() => clearPreview());

  // --- 已補寄 ---
  await add('AA0005', '缺件補寄', '少一件'); c = (await cases('AA0005'))[0];
  await ev(id => { const c = getCase(id), t = c.tasks[0]; t.contents = '補一件'; updTask(id, t.id, 'tracking', '388-744-5555'); updCase(id, 'closed', true); closeDrawer(); }, c.id);
  ok('輸入帶橫線的單號：自動去掉', (await cases('AA0005'))[0].tasks[0][2] === '3887445555');
  await ev(() => gotoTab('lookup')).catch(() => {}); await p.evaluate(() => { $('lkQ').value = '388-744-5555'; doLookup(); });
  let lk = await p.locator('#lkOut').innerText(); ok('補寄單號（帶橫線）查得到原訂單，並顯示紅字', /AA0005/.test(lk) && /補寄／重寄單號/.test(lk) && /已補寄，勿重寄：3887445555/.test(lk), lk);
  ok('已結案的訂單可以直接建新案', await add('AA0005', '再寄一次', '客人又要求寄') === 0);
  c = (await cases('AA0005'))[1]; await ev(id => openCase(id), c.id); ok('案件裡有紅字＋單號', /已補寄，勿重寄：3887445555/.test(await p.locator('#dBody').innerText())); await ev(() => closeDrawer());
  // 匯出：擋
  const pick = () => ev(id => { gotoTab('ship'); SHIPSEL.clear(); const c = getCase(id); c.tasks.forEach(t => SHIPSEL.add(c.id + '|' + t.id)); }, c.id);
  let dl = 0; p.on('download', () => dl++);
  await pick(); await p.click('button:has-text("匯出新竹上傳檔")'); await p.waitForSelector('dialog.ask');
  await p.click('dialog.ask button[data-v="ok"]'); await p.waitForTimeout(600); ok('沒打勾就按繼續：不會匯出', dl === 0 && (await cases('AA0005'))[1].tasks[0][1] === '待安排');
  await pick(); await p.click('button:has-text("匯出新竹上傳檔")'); await p.waitForSelector('dialog.ask'); await p.check('dialog.ask input[type=checkbox]');
  await p.click('dialog.ask button[data-v="ok"]'); ok('打勾沒填原因：不放行', /都要填原因/.test(await p.locator('#rsMsg').innerText()));
  await p.fill('dialog.ask input[data-r]', '補寄的又少一件'); await p.click('dialog.ask button[data-v="ok"]'); await p.waitForTimeout(900);
  ok('打勾＋原因：匯出，並留下紀錄', dl === 1 && await ev(id => getCase(id).log.some(l => /確認再寄一次，原因：補寄的又少一件/.test(l.m)), c.id), 'dl=' + dl);
  await pick(); await p.click('button:has-text("匯出新竹上傳檔")'); await p.waitForTimeout(900); ok('確認過的再匯出：不重複問', dl === 2 && !(await p.locator('dialog.ask').count()), 'dl=' + dl);
  // ＋寄出
  await ev(id => { openCase(id); }, c.id); const n0 = (await cases('AA0005'))[1].tasks.length;
  await p.click('#dBody button:text-is("＋寄出")'); await p.waitForSelector('dialog.ask'); await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  ok('＋寄出 按 Esc：不新增', (await cases('AA0005'))[1].tasks.length === n0); await ev(() => closeDrawer());
  // 併入時不自動加寄出
  await add('AA0006', '缺件補寄', '少一件'); c = (await cases('AA0006'))[0];
  await ev(id => { const c = getCase(id); c.tasks.push(newTask(c, '收回')); updTask(id, c.tasks[0].id, 'tracking', '3887446666'); closeDrawer(); }, c.id);
  await add('AA0006', '再寄一次', '客人催', 'merge'); let d = (await cases('AA0006'))[0]; ok('已補寄又併入「再寄一次」：不自動加寄出', d.tasks.filter(t => t[0] === '寄出').length === 1, JSON.stringify(d));
  // 補寄件退回 → 不擋
  await ev(id => { const c = getCase(id); applyReturn(c, {ret:{tracking:'3887446666'}, receivedAt:today()}); saveMain(); }, c.id);
  ok('補寄件已退回倉：不再擋', await ev(id => caseStop(getCase(id)) === null, c.id));
  // 原包裹晚到退回：仍要擋（最容易重複寄的情況）
  await ev(id => { const c = getCase(id); c.retParcels = ['3887446666']; c.tasks.push(Object.assign(newTask(c, '寄出'), {tracking:'3887446677', state:'已寄出', date:'2099-01-01'})); applyReturn(c, {ret:{tracking:'3887441006'}, receivedAt:'2099-01-02'}); saveMain(); }, c.id);
  ok('原包裹比較晚才退回：仍提醒已補寄', await ev(id => (caseStop(getCase(id))||[]).map(x => x.no).join() === '3887446677', c.id));

  // --- 來回件、另一筆託運單 ---
  c = (await cases('AA0001'))[0]; await ev(id => { const t = getCase(id).tasks.find(t => t.kind === '來回件'); updTask(id, t.id, 'tracking', '3887447001'); updTask(id, t.id, 'retTracking', '230-744-7002'); closeDrawer(); }, c.id);
  { const run = imp('P1', 'd.xlsx', [row(3, 'AA0003', '陳大文', '0911000003', '3887448001')]); await p.click('dialog.ask button[data-v="both"]'); await run; }   // 單號不同會問：兩張都有寄
  const ft = await ev(() => ['3887447001', '230 744 7002', '388-744-8001', '3887441001'].map(n => { const x = findTrack(n); return x && x.orderNo + ':' + x.leg; }).join());
  ok('來回件去程、回程、另一筆託運單、原單號都查得回來', ft === 'AA0001:go,AA0001:ret,AA0003:other,AA0001:orig', ft);
  const s2 = await ev(() => { F.kpi = 'all'; F.q = '230-744-7002'; const n = filteredCases().map(c => c.orderNo).join(); F.q = ''; return n; }); ok('案件總覽搜尋帶橫線的回程單號', s2 === 'AA0001', s2);
  ok('用回程單號建案：找得到原訂單', /AA0001/.test(await add('230-744-7002', '其他', '', '')));

  // --- 重新整理 ---
  await p.waitForTimeout(600); const n1 = await ev(() => DB.cases.length), q = await T.as(); ok('重新開啟後資料都在', await q.evaluate(() => DB.cases.length) === n1 && await q.evaluate(() => (findTrack('2307447002')||{}).orderNo) === 'AA0001');
  await q.close();

  // --- 真實備份檔相容 ---
  const bk = process.argv[2];
  if(bk){
    const raw = JSON.parse(fs.readFileSync(bk, 'utf8')), t0 = Date.now();
    await p.route('http://t.local/bk.json', r => r.fulfill({contentType:'application/json', body:JSON.stringify(raw)}));
    const r = await ev(async () => { window.prompt = () => '1'; const txt = await (await fetch('/bk.json')).text(); await restoreBackup(new File([txt], 'b.json')); renderAll();
      const old = JSON.parse(txt), st = DB.cases.map(caseStatus); let miss = 0, tr = 0;
      for(const c of old.main.cases) for(const t of c.tasks||[]) for(const k of ['tracking', 'retTracking']) if(t[k]){ tr++; const x = findTrack(t[k]); if(!x || x.orderNo !== c.orderNo) miss++; }
      const t1 = performance.now(); DB.cases.forEach(c => { openCase(c.id); }); closeDrawer(); const ms = performance.now() - t1;
      return {cases:DB.cases.length, oc:old.main.cases.length, orders:Object.values(ORDERS).reduce((n, o) => n + Object.keys(o).length, 0), oo:Object.values(old.orders).reduce((n, o) => n + Object.keys(o).length, 0), miss, tr, same:JSON.stringify(DB.cases) === JSON.stringify(old.main.cases), ms:Math.round(ms), stops:DB.cases.filter(c => caseStop(c)).length, st:st.length}; });
    ok('舊備份還原：案件、訂單筆數一樣，案件內容沒被改', r.cases === r.oc && r.orders === r.oo && r.same, JSON.stringify(r));
    ok('舊備份：每個案件都打得開、補寄與回程單號都查得回原訂單', r.miss === 0, JSON.stringify(r)); console.log('  備份檔', JSON.stringify(r), Date.now() - t0, 'ms');
  }
  ok('沒有頁面錯誤', !T.errs.length, T.errs.join('\n'));
  await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
