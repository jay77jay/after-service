// 站所電話通知（包裹還沒回來）：貼上後選「📞 站所通知」。全部用假資料。執行：node tests/stationcall.e2e.cjs
const {open, checker} = require('../../order-batcher/tests/lib.cjs');
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.as(), ev = (f, a) => p.evaluate(f, a);
  await ev(() => { DB.projects.push({id:'P1', name:'測試專案', kind:'project', client:'測試', sender:'測試', createdAt:nowIso(), orderCount:0}); ORDERS.P1 = {}; saveMain();
    [['AA00000001','3504340001'],['AA00000002','3504340002'],['AA00000003','3504340003']].forEach(([no, t], i) => createManualOrder('P1', {orderNo:no, name:'測試'+i, phone:'091100000'+i, address:'台北市測試路1號', tracking:t, contents:'x'})); rebuildIndex(); renderAll(); });
  const H = ['收貨人','收貨人電話','收貨地址','十碼貨號','訂單編號','備註'].join('\t');
  const line = (n, i, t, no) => ['測試'+i, '091100000'+i, '台北市測試路1號', t, no, '#1×1'].join('\t');
  const paste = async (t, d) => { await ev(() => gotoTab('add')); await p.fill('#pasteTxt', t); await p.fill('#pasteDate', d || '2026-12-30'); await ev(() => parsePaste()); };
  const go = async () => { await p.click('button:has-text("建立勾選的案件")'); await p.waitForTimeout(300); };
  const C = no => ev(no => DB.cases.filter(c => c.orderNo === no).map(c => ({type:c.type, label:c.typeLabel, req:c.request, ret:c.returnedToWh||'', calls:c.calls||[], tasks:c.tasks.length, st:(callStage(c)||{}).k, parcels:c.retParcels||[], id:c.id})), no);

  // 表格：預設仍是退回；整批切成站所通知
  await paste([H, line(0,0,'3504340001','AA00000001'), line(0,9,'3504349999','ZZ00000009')].join('\n'));
  ok('預設維持「已退回倉庫」', await ev(() => PREVIEW.every(x => x.back && !x.call && /^包裹退回倉庫/.test(x.request))));
  await p.click('#pvRet button:has-text("只是站所通知")');
  ok('整批切換：需求、標題都改掉', await ev(() => PREVIEW.every(x => !x.back && x.call && /^站所通知無法送達（託運單/.test(x.request))) && !/退回日|包裹退回倉庫/.test(await p.innerText('#pvTbl tr:first-child')));
  await p.click('#pvRet button:has-text("已經退回倉庫")');
  ok('可以切回來', await ev(() => PREVIEW.every(x => x.back && !x.call && /^包裹退回倉庫/.test(x.request) && x.typeLabel === '包裹退回')));
  await p.click('#pvRet button:has-text("只是站所通知")');
  await p.locator('#pvTbl select:has(option:text-is("地址有誤"))').first().selectOption('地址有誤');
  await p.selectOption('#pvRet select', 'P1'); await go();
  let a = await C('AA00000001'), z = await C('ZZ00000009');
  ok('主檔有的：1 筆配送異常、沒有退回日、有來電、沒有寄出任務', a.length === 1 && a[0].type === '配送異常' && !a[0].ret && !a[0].parcels.length && a[0].calls.length === 1 && a[0].calls[0].reason === '地址有誤' && a[0].calls[0].tracking === '3504340001' && a[0].calls[0].date === '2026-12-30' && !a[0].tasks && a[0].st === 'tell', a);
  ok('主檔沒有的：建立訂單並記來電', z.length === 1 && !z[0].ret && z[0].calls.length === 1 && z[0].calls[0].tracking === '3504349999' && (await ev(() => findTrack('3504349999').orderNo)) === 'ZZ00000009', z);
  ok('列在案件總覽上方', /AA00000001/.test(await p.innerText('#callBox')) && /ZZ00000009/.test(await p.innerText('#callBox')));
  // 同一份再貼：併入，不重複記來電
  await paste([H, line(0,0,'3504340001','AA00000001')].join('\n')); await p.click('#pvRet button:has-text("只是站所通知")'); await go(); a = await C('AA00000001');
  ok('重複貼：不多開案件、不多記來電', a.length === 1 && a[0].calls.length === 1, a);
  // 後來包裹真的回來
  await paste([H, line(0,0,'3504340001','AA00000001')].join('\n'), '2026-12-31'); await go(); a = await C('AA00000001');
  ok('之後真的退回：併入同一案件並登記退回', a.length === 1 && a[0].ret === '2026-12-31' && a[0].st === 'back' && a[0].calls.length === 1, a);
  // LINE 文字
  await paste('{配送異常}\n訂單編號：AA00000002\n需求：站所通知無法送達（託運單 3504340002），電話少一碼\n\n訂單編號：AA00000003\n需求：外箱破損');
  ok('文字寫「站所通知」自動選好，其他不動', await ev(() => !!PREVIEW[0].call && PREVIEW[0].call.reason === '聯繫不上收件人' && !PREVIEW[1].call));
  await go(); const b = await C('AA00000002'), c = await C('AA00000003');
  ok('文字貼上：記來電／只記案件', b[0].calls.length === 1 && b[0].calls[0].tracking === '3504340002' && !b[0].ret && c.length === 1 && !c[0].calls.length, {b, c});
  // 一筆退回、一筆通知
  await ev(() => { DB.cases = []; saveMain(); });
  await paste([H, line(0,0,'3504340001','AA00000001'), line(0,1,'3504340002','AA00000002')].join('\n'));
  await p.locator('#pvTbl select:has(option:text-is("📞 站所通知，還沒回來"))').nth(1).selectOption('1'); await p.locator('#previewCard').screenshot({path:process.env.SHOT || require('path').join(require('os').tmpdir(), 'stationcall.png')}); await go();
  a = await C('AA00000001'); const d = await C('AA00000002');
  ok('可以一筆一筆分開選', a[0].ret === '2026-12-30' && !a[0].calls.length && !d[0].ret && d[0].calls.length === 1, {a, d});
  ok('沒有程式錯誤', !T.errs.length, T.errs);
  await end(T);
})().catch(e => { console.log(e); process.exit(1); });
