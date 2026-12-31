// 物流來電清單：直接填期限、整批下載給客戶。全部用假資料。執行：node tests/callexport.e2e.cjs
const {open, checker, XLSX, fs, path} = require('../../order-batcher/tests/lib.cjs');
const os = require('os'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'as-ce-'));
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.as(), ev = (f, a) => p.evaluate(f, a), wait = n => p.waitForTimeout(n);
  await ev(() => { for(const id of ['P1','P2']){ DB.projects.push({id, name:'測試'+id, kind:'project', client:'廠商'+id, sender:'測試', createdAt:nowIso(), orderCount:0}); ORDERS[id] = {}; } saveMain();
    [['P1','AA00000001','3504340001'],['P1','AA00000002','3504340002'],['P2','BB00000003','3504340003']].forEach(([pid, no, t], i) => createManualOrder(pid, {orderNo:no, name:'收件甲'+i, phone:'091100000'+i, address:'台北市測試路1號', tracking:t, contents:'T恤 M×1'}));
    CUR = 'P1'; rebuildIndex(); renderAll(); gotoTab('add'); });
  await p.fill('#pasteTxt', '3504340001 地址有誤，路名是英文\n3504340002 電話少一碼\n3504340003 站所通知無法送達'); await ev(() => { $('pasteDate').value = today(); parsePaste(); }); await wait(300);
  await p.click('button:has-text("建立勾選的案件")'); await wait(400); await ev(() => gotoTab('cases'));
  const D = await ev(() => [today(), addDays(today(),1), addDays(today(),3), addDays(today(),-1)]), hold = no => ev(no => lastCall(DB.cases.find(c => c.orderNo === no)).hold, no), inp = async no => `[data-hold="${await ev(no => DB.cases.find(c => c.orderNo === no).id, no)}"]`;
  ok('三件都沒期限，提供一次填', /還有 3 件沒填期限/.test(await p.innerText('#callBox')));
  // 逐格填
  const a = await inp('AA00000001'), b = await inp('AA00000002');
  await p.click(a); ok('點日期格不會打開案件', !await ev(() => document.querySelector('#dBody').innerHTML));
  await p.fill(a, D[2]); await p.focus(b); await wait(200);
  ok('離開格子就存', await hold('AA00000001') === D[2]);
  ok('填下一格時游標不跑掉', await ev(b => document.activeElement === document.querySelector(b), b));
  await p.fill(b, D[3]); await p.click('h3:has-text("物流來電待追蹤")'); await wait(200); ok('比通知日早：不存', await hold('AA00000002') === '' && await p.inputValue(b) === '');
  await p.fill(a, D[1]); await wait(1800); ok('選完不用離開也會自己存', await hold('AA00000001') === D[1]);
  await p.click('h3:has-text("物流來電待追蹤")'); await wait(100);
  await p.fill('#holdAll', D[2]); await p.click('button:has-text("全部套用")'); await wait(200);
  ok('一次填：只補空白的，不蓋掉已填的', await hold('AA00000001') === D[1] && await hold('AA00000002') === D[2] && await hold('BB00000003') === D[2]);
  // 案件裡面也能改
  await ev(() => openCase(DB.cases.find(c => c.orderNo === 'AA00000002').id)); await p.fill('#dBody ' + b, ''); await p.focus('#dBody pre.out ~ div button, #dBody button'); await wait(300); ok('案件裡可以清掉', await hold('AA00000002') === ''); await ev(() => closeDrawer());
  await p.screenshot({path:process.env.SHOT || path.join(TMP, 'c.png')});
  // 下載
  const dl = async sel => { const got = [], h = d => got.push(d); p.on('download', h); await p.click(sel); await wait(1500); p.off('download', h); const out = {}; for(const d of got){ const f = path.join(TMP, Math.random() + '.xlsx'); await d.saveAs(f); out[d.suggestedFilename()] = XLSX.utils.sheet_to_json(XLSX.read(new Uint8Array(fs.readFileSync(f)), {type:'array'}).Sheets['待確認'], {header:1, defval:''}); } return out; };
  await p.click('#callDl'); await p.click('dialog button:has-text("取消")'); ok('取消：不會記成已通知', await ev(() => DB.cases.every(c => !lastCall(c).told)));
  await p.click('#callDl'); const dt = await p.innerText('dialog.ask'); ok('提醒分 2 檔、1 件沒期限', /分成 2 個檔/.test(dt) && /有 1 件沒填保留期限/.test(dt), dt);
  const X = await dl('dialog button:has-text("下載 3 件")'), k = Object.keys(X), one = X[k.find(n => /廠商P1/.test(n))], two = X[k.find(n => /廠商P2/.test(n))];
  ok('兩家廠商分開', k.length === 2 && one.length === 5 && two.length === 4, k);
  const R = Object.fromEntries(one.slice(3).map(r => [r[0], r]));
  ok('只有 6 欄', one[2].join() === '訂單編號,託運單號,商品,通知日,物流說明,站所通知包裹保留到', one[2]);
  ok('站所原文、期限', R.AA00000001[1] === '3504340001' && R.AA00000001[2] === 'T恤 M×1' && R.AA00000001[4] === '地址有誤，路名是英文' && R.AA00000001[5] === await ev(d => md(d), D[1]) && R.AA00000002[4] === '電話少一碼' && !R.AA00000002[5], R);
  ok('沒有姓名、電話、地址', !/收件甲|09110000|測試路/.test(JSON.stringify(X)));
  ok('記成等廠商回覆', await ev(() => DB.cases.every(c => callStage(c).k === 'wait')));
  await p.reload(); await p.waitForFunction(() => BASE.settings != null); await wait(500);
  ok('重新整理後期限、通知都還在', await hold('AA00000001') === D[1] && await ev(() => DB.cases.every(c => lastCall(c).told)));
  await p.click('#callDl'); ok('都通知過：只有「全部還沒回覆」', !/只下載還沒通知/.test(await p.innerText('dialog.ask')) && /全部還沒回覆的 3 件/.test(await p.innerText('dialog.ask')));
  ok('沒有程式錯誤', !T.errs.length, T.errs); end();
})().catch(e => { console.log(e); process.exit(1); });
