// 第二批：退回登記、匯入改善、廠商資料夾。全部用假資料。執行：node tests/returnscan.e2e.cjs
const {open, checker, book, XLSX, fs, path} = require('../../order-batcher/tests/lib.cjs');
const os = require('os'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'as-ret-'));
const H = ['建單時間', '發送人名稱', '訂單號碼', '', '收貨人', '收貨人電話', '收貨地址', '十碼貨號', '備註', '件數', '代收貨款', '指配日期'];   // D 欄沒標題
const row = (seq, no, name, phone, trk, pcs = '1') => ['2026-12-20 10:00:00', '測試廠商', seq, no, name, phone, '台北市測試路' + seq + '號', trk, '商品×1', pcs, '0', ''];
(async () => {
  const T = await open(), {ok, end} = checker();
  // 資料夾功能要在安全網址（localhost）才有
  await T.ctx.route('http://localhost/**', r => r.fulfill({contentType:'text/html; charset=utf-8', body:fs.readFileSync(path.join(__dirname, '..', 'index.html'))}));
  const go = async () => { const p = await T.ctx.newPage(); p.notes = []; p.on('pageerror', e => T.errs.push(e.message)); p.on('dialog', d => { p.notes.push(d.message()); d.accept(); }); await p.goto('http://localhost/after-service/'); await p.waitForFunction(() => BASE.settings != null); await p.waitForTimeout(400); return p; };
  let p = await go(); const ev = (f, a) => p.evaluate(f, a);
  await ev(() => { DB.projects.push({id:'P1', name:'測試專案', kind:'project', client:'測試廠商', sender:'測試廠商', createdAt:nowIso(), orderCount:0}); ORDERS.P1 = {}; saveMain(); renderAll(); });
  const imp = async (name, sheets, btn) => { const f = book(path.join(TMP, name), sheets), b = fs.readFileSync(f).toString('base64');
    await ev(() => { $('impProj').value = 'P1'; });
    const run = ev(async ([b, n]) => { const u = Uint8Array.from(atob(b), c => c.charCodeAt(0)); await importMaster([new File([u], n)]); return $('impOut').textContent; }, [b, name]);
    let asked = ''; if(btn != null){ await p.waitForSelector('dialog.ask', {timeout:5000}); asked = await p.locator('dialog.ask').innerText(); await p.click(`dialog.ask button[data-v="${btn}"]`); }
    return {out:await run, asked}; };
  const cnt = () => ev(() => Object.keys(ORDERS.P1).length), scan = async v => { await p.fill('#rsIn', v); await p.press('#rsIn', 'Enter'); await p.waitForTimeout(120); return p.locator('#rsMsgBar').innerText(); };

  // --- 匯入 ---
  let r = await imp('新竹物流查詢單號.xlsx', [['工作表1', [H, row(1, 'P24990O3K0KCKXIC5CSF', '王小明', '0911000001', '388-744-1935'), row(2, 'P24990A3B05CDEFGHIJK', '李小華', '0911000002', '3887441946'), row(3, 'AA0003', '陳大文', '0911000003', '3887441950', '2'), row(4, 'AA0004', '林四', '0911000004', '3887441961'), row(5, 'AA0005', '周五', '0911000005', '3887441972')]]]);
  ok('D 欄沒標題：當作訂單編號匯入', await cnt() === 5 && await ev(() => ORDERS.P1.AA0003 && ORDERS.P1.AA0003.pieces === '2'), r.out);
  r = await imp('序號.xlsx', [['S', [H, row(1, '1', '甲', '0922000001', '3887450001'), row(2, 'BB0002', '乙', '0922000002', '3887450002')]]], '');
  ok('訂單編號是序號：警告並停止，整檔都沒進來', /序號/.test(r.asked) && /沒有匯入/.test(r.out) && await cnt() === 5, r.out);
  r = await imp('序號.xlsx', [['S', [H, row(1, '1', '甲', '0922000001', '3887450001'), row(2, 'BB0002', '乙', '0922000002', '3887450002')]]], 'alt');
  ok('選「改用託運單號當編號」：都匯入', await cnt() === 7 && await ev(() => !ORDERS.P1['1'] && ORDERS.P1['3887450001'].name === '甲'), r.out);
  r = await imp('序號.xlsx', [['S', [H, row(1, '1', '甲', '0922000001', '3887450001')]]]); ok('同一份再匯入：不再問、不重複', await cnt() === 7, r.out);
  r = await imp('遺失.xlsx', [['S', [H, row(1, 210123456789012345, '丙', '0922000003', '3887450003')]]], ''); ok('後幾碼被 Excel 弄丟：警告並停止', /已經遺失/.test(r.asked), r.asked);
  r = await imp('店到店.xlsx', [['店到店', [['單號', '訂單編號', '收件人', '收件人電話', '收件人店名/店號', '查詢單號'], ['1', 'CC0001', '超商甲', '0933000001', '7-11 測試門市 / 123456', 'J12345678912']]]]);
  ok('7-11 店到店分頁', await ev(() => (findTrack('J12345678912')||{}).orderNo) === 'CC0001', r.out);
  r = await imp('A.店到店成功訂單報表.xlsx', [['成功訂單', [['寄件類型', '寄件人姓名', '寄件服務', '取件店舖', '取件店號', '收件人姓名', '收件人手機國碼', '收件人手機', '包裹代收金額', '備註', '訂單編號'], ['A', '店家', '1', '全家測試店', '012345', '超商乙', '886', '933000002', '0', '792_CC0002', '12345678901']]]]);
  ok('全家原始報表：編號取自備註，條碼也刷得到', await ev(() => { const o = ORDERS.P1.CC0002; return o && o.phone === '0933000002' && findTrack('4567890130001234').orderNo === 'CC0002'; }), r.out);
  r = await imp('列印資訊.xlsx', [['S', [['服務類型', '交貨便代碼', '收件門市', '門市店號', '收件人姓名', '收件人電話', '包裏運費'], ['x', 'J1', 'y', '1', '王*明', '091***', '60']]]]); ok('7-11 列印資訊：說明為什麼不能用', /沒有訂單編號/.test(r.out), r.out);

  // --- 刷條碼 ---
  await ev(() => { const c = makeCase({pid:'P1', orderNo:'AA0004', type:'換貨', request:'換尺寸'}); const t = c.tasks[0]; t.tracking = '3887460001'; t.retTracking = '2307460002'; t.state = '已寄出'; t.date = '2026-12-22'; DB.cases.push(c);
    const d = makeCase({pid:'P1', orderNo:'AA0005', type:'收回', request:'收回'}); d.tasks[0].tracking = '2307460003'; d.tasks[0].state = '已叫件'; d.tasks[0].date = '2026-12-22'; DB.cases.push(d); saveMain(); gotoTab('ret'); });
  ok('帶橫線的單號', /王小明/.test(await scan('388-744-1935'))); ok('重複刷：提示、不多一列', /已經刷過/.test(await scan('3887441935')) && await ev(() => RS.rows.length) === 1);
  ok('多件：顯示已刷 1／2', /1／2/.test(await scan('388 744 1950')));
  ok('找不到：進待查，不擋下一件', /待查/.test(await scan('3999999999')) && /來回件的回程/.test(await scan('230-746-0002')) && /收回件/.test(await scan('2307460003')));
  await scan('9988776655');
  ok('可以建立 4、待查 2', /4 件/.test(await p.locator('#rsOkTitle').innerText()) && /2 件/.test(await p.locator('#rsWaitTitle').innerText()));
  await p.screenshot({path:path.join(TMP, 'scan.png'), fullPage:true});
  await p.close(); p = await go(); await ev(() => gotoTab('ret')); ok('關掉網頁再開：刷過的都還在', await ev(() => RS.rows.length) === 6);
  await p.click('#rsGo'); await p.waitForTimeout(500);
  ok('沒刷齊會先提醒', p.notes.some(t => /還沒刷齊/.test(t) && /1／2/.test(t)), JSON.stringify(p.notes));
  ok('建立後登記退回倉', await ev(() => { const c = DB.cases.find(c => c.orderNo === 'P24990O3K0KCKXIC5CSF'); return c && c.returnedToWh === today() && c.retParcels[0] === '3887441935'; }));
  ok('還差 1 件有註明', await ev(() => { const c = DB.cases.find(c => c.orderNo === 'AA0003'); return /還差 1 件/.test(c.notes) && c.retShort.all === 2; }));
  ok('來回件回程：已收回，不當成退回', await ev(() => { const c = DB.cases.find(c => c.orderNo === 'AA0004'); return c.tasks[0].state === '已收回' && c.tasks[0].retDate === today() && !c.returnedToWh; }));
  ok('收回件：已收回', await ev(() => { const t = DB.cases.find(c => c.orderNo === 'AA0005').tasks[0]; return t.state === '已收回' && t.callDate === '2026-12-22'; }));
  ok('待查留著', await ev(() => RS.rows.map(r => r.no).sort().join()) === '3999999999,9988776655');
  ok('登記過的再刷：提示已登記', /已經登記過/.test(await scan('3887441935'))); await ev(() => rsDel(RS.rows.find(r => r.no === '3887441935').id));
  ok('補刷第 2 件', /補刷/.test(await scan('3887441950'))); await p.click('#rsGo'); await p.waitForTimeout(400); ok('件數補齊，沒有多開案件', await ev(() => { const a = DB.cases.filter(c => c.orderNo === 'AA0003'); return a.length === 1 && !a[0].retShort; }));

  // --- 標籤電話＋姓名 ---
  const id = await ev(() => RS.rows.find(r => r.no === '3999999999').id), find = async (tel, name) => { await p.fill(`[data-tel="${id}"]`, tel); await p.fill(`[data-name="${id}"]`, name); await p.click(`tr:has([data-tel="${id}"]) button:text-is("找")`); await p.waitForTimeout(150); return p.locator(`tr:has([data-tel="${id}"])`).innerText(); };
  ok('電話對、姓名不對：不列出來', /姓名都不一樣/.test(await find('2499-0305', '張三')));
  let tx = await find('2499-0305', '李小華'); ok('數字相同的兩張單，只列姓名也對的', /P24990A3B05/.test(tx) && !/P24990O3K0/.test(tx), tx);
  ok('只有一筆也不會自動採用', await ev(() => rsEval(RS.rows.find(r => r.no === '3999999999')).k) === 'wait');
  await p.click('text=就是這張'); await p.waitForTimeout(150); await p.click('#rsGo'); await p.waitForTimeout(400);
  ok('人工確認後建立，留下標籤單號', await ev(() => { const c = DB.cases.find(c => c.orderNo === 'P24990A3B05CDEFGHIJK'); return c && c.returnedToWh && c.retParcels.includes('3999999999') && c.log.some(l => /人工確認/.test(l.m)); }));
  ok('那張標籤單號再刷：知道登記過', /已經登記過/.test(await scan('3999999999')), await p.locator('#rsMsgBar').innerText()); await ev(() => rsUpdate(S => { S.rows = S.rows.filter(r => r.no !== '3999999999'); }));

  // --- 待查：之後匯入主檔自動對上 ---
  r = await imp('補匯.xlsx', [['S', [H, row(9, 'DD0009', '後來匯入', '0944000009', '9988776655')]]]); ok('匯入後待查自動對上，並提醒去確認', /待查清單有 1 件對到/.test(r.out) && await ev(() => rsEval(RS.rows[0]).k) === 'back', r.out);
  await ev(() => gotoTab('ret')); await p.click('#rsGo'); await p.waitForTimeout(400); ok('全部處理完：清單清空', await ev(() => RS.rows.length) === 0);

  // --- 廠商資料夾（瀏覽器內建的測試資料夾）---
  const files = {'12月/1224/日常廠商1224新竹物流查詢單號.xlsx':[H, row(1, 'EE0001', '日常甲', '0955000001', '3887470001'), row(2, 'EE0002', '不相關', '0955000002', '3887470002')], '12月/1223/日常新竹單號1223.xlsx':[H, row(1, 210123456789012345, '日常乙', '0955000003', '3887470003')],
    '日常新竹單號1220.xlsx':[H, row(1, 'P5566O7788XX', '日常丙', '0955000004', '3887470004')], '帳號密碼單號.xlsx':[H, row(1, 'ZZ1', '不能讀', '0955000009', '3887470009')]};
  const enc = Object.fromEntries(Object.entries(files).map(([n, a], i) => [n, fs.readFileSync(book(path.join(TMP, 'd' + i + '.xlsx'), [['S', a]])).toString('base64')]));
  await ev(async enc => { const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('廠商測試', {create:true});
    for(const [n, b] of Object.entries(enc)){ const ps = n.split('/'), fn = ps.pop(); let d = root; for(const x of ps) d = await d.getDirectoryHandle(x, {create:true}); const w = await (await d.getFileHandle(fn, {create:true})).createWritable(); await w.write(Uint8Array.from(atob(b), c => c.charCodeAt(0))); await w.close(); }
    for(const k of ['queryPermission', 'requestPermission']) FileSystemHandle.prototype[k] = async () => 'granted'; window.showDirectoryPicker = async () => root; }, enc);
  for(const n of ['3887470001', '3887470003', '3887470009', '3777777777']) await scan(n);
  await ev(() => rsUpdate(S => Object.assign(S.rows.find(r => r.no === '3777777777'), {tel:'5566-7788', name:'日常丙'})));
  await p.fill('#rfClient', '日常廠商'); await p.click('#rfGo'); await p.waitForFunction(() => /找完了|出錯/.test($('rfOut').textContent), null, {timeout:15000}); const o1 = await p.locator('#rfOut').innerText();
  ok('資料夾：找到的單帶入，只帶那幾張', await ev(() => { const P = DB.projects.find(p => p.name === '日常廠商-日常'); return P && Object.keys(ORDERS[P.id]).sort().join(); }) === '3887470003,EE0001,P5566O7788XX', o1);
  ok('資料夾：檔名有「帳號密碼」的不開', /還有 2 件待查/.test(o1), o1);
  ok('資料夾：電話＋姓名符合的，還是要人工確認', /就是這張/.test(await p.locator('#rsWait').innerText()));
  ok('資料夾有記住', await ev(async () => (await kvGet('dir:日常廠商')).name) === '廠商測試');
  await p.screenshot({path:path.join(TMP, 'wait.png'), fullPage:true});

  // --- 備份 ---
  const bk = await ev(async () => { const data = JSON.parse(JSON.stringify({app:'ezfun-aftersales', version:VERSION, exportedAt:nowIso(), main:DB, orders:ORDERS, retscan:RS})), n = RS.rows.length; window.prompt = () => '1';
    const old = JSON.parse(JSON.stringify(data)); delete old.retscan; await restoreBackup(new File([JSON.stringify(old)], 'old.json')); const a = RS.rows.length; await restoreBackup(new File([JSON.stringify(data)], 'new.json')); return [n, a, RS.rows.length, DB.cases.length === data.main.cases.length]; });
  ok('備份：待查清單有存進去；沒有這欄的舊備份也能還原', bk[0] === 4 && bk[1] === 0 && bk[2] === 4 && bk[3], JSON.stringify(bk));
  await p.waitForTimeout(500); const q = await go(); ok('兩個分頁同時刷：都留下', await (async () => { await Promise.all([p.evaluate(() => rsAdd('1112223334')), q.evaluate(() => rsAdd('1112223335'))]); await p.waitForTimeout(400); return (await p.evaluate(() => RS.rows.length)) === 6 && (await q.evaluate(() => RS.rows.length)) === 6; })());
  ok('沒有頁面錯誤', !T.errs.length, T.errs.join('\n')); console.log('截圖', TMP);
  await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
