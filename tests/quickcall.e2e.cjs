// 站所來電快速登記：一行「託運單號 原因」。全部用假資料。執行：node tests/quickcall.e2e.cjs
const {open, checker, book, fs, path} = require('../../order-batcher/tests/lib.cjs');
const os = require('os'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'as-qc-'));
const H = ['建單時間','發送人名稱','訂單號碼','欄1','收貨人','收貨人電話','收貨地址','十碼貨號','備註','件數'];
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.as(), ev = (f, a) => p.evaluate(f, a), wait = n => p.waitForTimeout(n);
  await ev(() => { for(const id of ['P1','P2']){ DB.projects.push({id, name:'測試'+id, kind:'project', client:'測試', sender:'測試', createdAt:nowIso(), orderCount:0}); ORDERS[id] = {}; } saveMain();
    [['P1','AA00000001','3504340001'],['P1','AA00000002','3504340002'],['P2','BB00000003','3504340003']].forEach(([pid, no, t], i) => createManualOrder(pid, {orderNo:no, name:'測試'+i, phone:'091100000'+i, address:'台北市測試路1號', tracking:t, contents:'x'}));
    DB.cases.push(makeCase({pid:'P2', orderNo:'BB00000003', type:'換貨', receivedAt:'2026-12-20'})); CUR = 'P1'; rebuildIndex(); renderAll(); });
  const paste = async (t, d) => { await ev(() => gotoTab('add')); await p.fill('#pasteTxt', t); await p.fill('#pasteDate', d || '2026-12-30'); await ev(() => parsePaste()); await wait(300); };
  const go = async () => { await p.click('button:has-text("建立勾選的案件")'); await wait(400); };
  const C = no => ev(no => DB.cases.filter(c => c.orderNo === no).map(c => ({type:c.type, calls:(c.calls||[]).map(q => [q.date, q.reason, q.tracking]), ret:c.returnedToWh||'', tasks:c.tasks.length})), no);

  await paste('3504340001  收件地址有誤 聯繫不上\n\n350-434-0002 收件人聯繫不上\n350 434 0003 電話關機\n3508819484 收件人聯繫不上\n3504341151 拒收');
  ok('接得上的 3 件進預覽，都是站所通知', await ev(() => PREVIEW.length === 3 && PREVIEW.every(x => x.order && x.call && x.type === '配送異常')), await ev(() => PREVIEW.map(x => [x.orderNo, x.call])));
  ok('原因自動判斷', (await ev(() => PREVIEW.map(x => x.call.reason).join())) === '地址有誤,聯繫不上收件人,聯繫不上收件人');
  ok('別的專案已有未結案案件：預設併入', await ev(() => PREVIEW[2].pid === 'P2' && PREVIEW[2].action === 'merge'));
  const box = await p.innerText('#cwAdd');
  ok('接不上的列出來並請人提供託運資料', /有 2 件站所來電接不上訂單，請提供託運資料/.test(box) && /3508819484/.test(box) && /3504341151/.test(box), box);
  ok('只有抄錯的單號提醒檢查碼', (box.match(/檢查碼不對/g)||[]).length === 1);
  await p.screenshot({path:process.env.SHOT || path.join(TMP, 'q.png'), fullPage:true});
  await go(); let a = await C('AA00000001'), b = await C('AA00000002'), c = await C('BB00000003');
  ok('建立：各 1 筆、有來電、沒退回、沒寄出任務', [a, b].every(x => x.length === 1 && x[0].type === '配送異常' && x[0].calls.length === 1 && !x[0].ret && !x[0].tasks) && b[0].calls[0][2] === '3504340002', {a, b});
  ok('併入換貨案件，沒有另開', c.length === 1 && c[0].type === '換貨' && c[0].calls.length === 1, c);
  await paste('3504340001 收件地址有誤 聯繫不上'); ok('同一天同一通再貼：略過', await ev(() => PREVIEW[0].action === 'skip'));
  await paste('3504340001 收件地址有誤 聯繫不上', '2026-12-31'); await go(); a = await C('AA00000001');
  ok('隔天又來電：併入同一案件，記第 2 次', a.length === 1 && a[0].calls.length === 2, a);
  // 重新整理後提醒還在；備份帶得到
  await p.reload(); await p.waitForFunction(() => BASE.settings != null); await wait(500);
  ok('重新整理後提醒還在，案件總覽也看得到', /請提供託運資料/.test(await p.innerText('#cwCases')) && await ev(() => RS.calls.length === 2));
  // 退回登記存檔不會弄丟來電清單
  await ev(() => rsUpdate(S => { S.rows.push({id:'x', no:'3999999999', n:1, at:'2026-12-30'}); })); ok('退回待查和來電清單互不影響', await ev(() => RS.calls.length === 2 && RS.rows.length === 1)); await ev(() => rsUpdate(S => { S.rows = []; }));
  // 匯入託運資料 → 接上
  const f = fs.readFileSync(book(path.join(TMP, 'a.xlsx'), [['S', [H, ['2026-12-30 10:00:00','測試',1,'DD00000009','丁','0911000009','台北市測試路9號','3508819484','x','1']]]])).toString('base64');
  await ev(() => { $('impProj').value = 'P1'; }); const out = await ev(async b => { const u = Uint8Array.from(atob(b), c => c.charCodeAt(0)); await importMaster([new File([u], 'a.xlsx')]); return $('impOut').textContent; }, f);
  ok('匯入後提示有 1 件接得上了', /有 1 件站所來電接得上訂單了/.test(out), out);
  ok('匯入後專案選單不會跳回；換目前專案才跟著換', await ev(() => { $('impProj').value = 'P2'; renderAll(); const a = $('impProj').value; CUR = 'P2'; renderAll(); CUR = 'P1'; renderAll(); return a === 'P2' && $('impProj').value === 'P1'; }));
  await ev(() => gotoTab('cases')); await p.click('#cwCases button:has-text("帶入")'); await wait(200);
  ok('帶入時用原本的通知日', await ev(() => PREVIEW.length === 1 && PREVIEW[0].orderNo === 'DD00000009' && PREVIEW[0].receivedAt === '2026-12-30'));
  await go(); const d = await C('DD00000009'); ok('建立後從提醒清單消失，另一件還在', d.length === 1 && d[0].calls[0][0] === '2026-12-30' && await ev(() => RS.calls.length === 1 && RS.calls[0].no === '3504341151'), d);
  await ev(() => { window.confirm = () => true; }); await p.click('#cwCases button:has-text("刪除")'); await p.waitForFunction(() => !RS.calls.length, null, {timeout:5000}); ok('可以刪掉打錯的', await ev(() => !RS.calls.length && !$('cwAdd').innerHTML));
  // 混著貼、不能誤判
  await paste('{配送異常}\n訂單編號：AA00000002\n需求：站所通知無法送達，查無此人\n\n3504340003 收件人聯繫不上');
  ok('LINE 文字和來電混著貼：兩筆都讀到', await ev(() => PREVIEW.length === 2 && PREVIEW[0].orderNo === 'AA00000002' && !/3504340003/.test(PREVIEW[0].request) && PREVIEW[1].callNo === '3504340003'));
  ok('不會誤判的行', await ev(() => ['0911000001 聯絡不上', '3504340001 改地址 台北市信義區測試路1號', '3504340001 換貨', '3504340001 已送達', '3504340001', '訂單編號：AA00000001'].every(t => !splitCalls(t).calls.length) && !splitCalls('需求：說明\n3504340001 聯繫不上').calls.length));
  ok('沒有程式錯誤', !T.errs.length, T.errs);
  end();
})().catch(e => { console.log(e); process.exit(1); });
