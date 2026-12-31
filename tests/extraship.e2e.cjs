// 廠商請我們另外出一筆貨：貼 LINE 原文建單。全部用假資料。執行：node tests/extraship.e2e.cjs
const {open, checker, XLSX, fs, path} = require('../../order-batcher/tests/lib.cjs');
const os = require('os'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'as-ex-'));
const MSG = '不好意思 另外有一件事情想請問一下先前同事\n@TEST NAME  有跟您說到有一筆要另外請妳們幫忙出貨的嗎?\n\nTEST STAR long Sleeve Tee-RedxGray\nM×2+L×4  共6件\n\nlala快遞，東西寄出通知，運費到付\n\n收件人：王小明\n0911000001\n台北市中正區測試路一段1巷2號';
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.as(), ev = (f, a) => p.evaluate(f, a), wait = n => p.waitForTimeout(n);
  await ev(async () => {
    await new Promise((res, rej) => { const q = indexedDB.open('ezfun-order-batcher', 1); q.onupgradeneeded = () => { const s = q.result.createObjectStore('projects', {keyPath:'id'});
      s.put({id:'OB1', name:'測試寄送', settings:{sender:'測試'}, sku:{'（1）TEST STAR Long Sleeve Tee【Red×Gray】M號':'T-RG-M','（2）TEST STAR Long Sleeve Tee【Red×Gray】L號':'T-RG-L','（3）TEST STAR Long Sleeve Tee【White×Gray】M號':'T-WG-M'}, sgname:{}}); };
      q.onsuccess = () => { q.result.close(); res(); }; q.onerror = () => rej(q.error); });
    DB.projects.push({id:'D', name:'日常', kind:'daily', client:'日常', createdAt:nowIso(), orderCount:0}, {id:'P1', name:'測試寄送', kind:'project', client:'測試', sender:'測試', obIds:['OB1'], createdAt:nowIso(), orderCount:0});
    ORDERS.D = {}; ORDERS.P1 = {}; saveMain(); createManualOrder('P1', {orderNo:'AA00000001', name:'王小明', phone:'0911000001', address:'台北市測試路1號', tracking:'3504340001'}); renderAll(); });
  const paste = async t => { await ev(() => { clearPreview(); gotoTab('add'); }); await p.fill('#pasteTxt', t); await p.click('button:has-text("解析")'); await wait(400); return ev(() => PREVIEW.map(x => ({...x, order:x.order && x.order.orderNo}))); };
  let v = await paste(MSG), a = v[0];
  ok('原文直接讀：姓名、電話、地址', v.length === 1 && a.reqName === '王小明' && a.reqPhone === '0911000001' && a.addrForNew === '台北市中正區測試路一段1巷2號', a);
  ok('商品和 SKU（顏色尺寸都對）', a.ship.contents === 'TEST STAR long Sleeve Tee-RedxGray M×2、TEST STAR long Sleeve Tee-RedxGray L×4' && a.ship.items.split('\n').map(x => x.split(' ').slice(0,2).join(' ')).join() === 'T-RG-M 2,T-RG-L 4', a.ship);
  ok('類型、物流、沒有警告', a.type === '另外出貨' && a.ship.carrier === 'Lalamove' && /運費到付/.test(a.ship.remark) && !a.warns.length, a);
  ok('同電話有舊訂單：不併、有提醒；專案自動選對', !a.order && /AA00000001/.test(a.infos.join()) && a.createPid === 'P1', a);
  await p.screenshot({path:path.join(TMP, 'a.png'), fullPage:true});
  await p.click('button:has-text("建立勾選的案件")'); await wait(400);
  const C = () => ev(() => DB.cases.filter(c => c.type === '另外出貨').map(c => ({no:c.orderNo, id:c.id, st:caseStatus(c), res:caseResolution(c).v, t:c.tasks, o:ORDERS.P1[c.orderNo]})));
  let c = await C(); ok('建立 1 筆寄出任務，內容都帶進去', c.length === 1 && /^D\d+-01$/.test(c[0].no) && c[0].t.length === 1 && c[0].t[0].kind === '寄出' && c[0].t[0].name === '王小明' && c[0].t[0].phone === '0911000001' && /1巷2號/.test(c[0].t[0].address) && /T-RG-L 4/.test(c[0].t[0].items) && c[0].res === '另外出貨', c);
  v = await paste(MSG); ok('同一段再貼一次：預設略過', v[0].action === 'skip' && !v[0].chk && /已經建過/.test(v[0].warns.join()), v[0]);
  await ev(() => { SHIPSEL.clear(); gotoTab('ship'); shipToggle(true); }); p.notes.length = 0;
  await p.click('#toObBtn'); await p.click('button:has-text("匯出新竹上傳檔")'); await wait(200);
  c = await C(); ok('Lalamove 不能傳阿空、不能匯出新竹', p.notes.filter(n => /Lalamove，不用做託運單/.test(n)).length === 2 && c[0].t[0].state === '待安排' && !c[0].t[0].toOb, p.notes);
  await p.screenshot({path:path.join(TMP, 'b.png')});
  await p.click('#shipTbl button:has-text("已叫車寄出")'); await wait(300); c = await C();
  ok('已叫車寄出', c[0].t[0].state === '已寄出' && !!c[0].t[0].date && c[0].st === '已完成', c[0]);
  await ev(() => { CUR = 'P1'; renderAll(); gotoTab('sg'); sgToggle('out', true); });
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("匯出 SG 出庫單（扣庫存）")')]), f = path.join(TMP, 'sg.xlsx'); await dl.saveAs(f);
  const wb = XLSX.readFile(f), R = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
  ok('SG 出庫單：SKU、數量、配送方式 Lalamove', R.length === 2 && R.map(x => x['商品SKU'] + x['商品數量']).join() === 'T-RG-M2,T-RG-L4' && R.every(x => x['配送方式'] === 'Lalamove' && !/售後/.test(x['附注'])), R);
  // 其他寫法
  v = await paste(MSG.replace('共6件', '共7件')); ok('件數不合會提醒', /共 7 件，讀到 6 件/.test(v[0].warns.join()), v[0].warns);
  v = await paste(MSG.replace('RedxGray', 'BluexGray')); ok('沒有完全一樣的品名：不猜 SKU', !v[0].ship.items && v[0].warns.filter(w => /找不到 SKU/.test(w)).length === 2 && v[0].createPid === 'D', v[0]);
  v = await paste('麻煩幫忙出貨\n毛巾 ×3\n紅×灰上衣 L*1\n貼紙\n姓名：李小華\n電話：0911-000-002\n地址：新北市測試區測試街3號'); a = v[0];
  ok('沒尺寸、多品項、有標籤也讀得到', a.ship.contents === '毛巾×3、紅×灰上衣 L×1' && a.reqPhone === '0911000002' && a.addrForNew === '新北市測試區測試街3號' && !a.ship.carrier && /貼紙/.test(a.warns.join()), a);
  p.notes.length = 0; await paste(MSG + '\n收件人：李小華\n0911000002'); ok('兩個收件人：請分開貼', /2 個收件人/.test(p.notes.join()), p.notes);
  // 原本的讀法不受影響
  v = await paste('{換貨}\n訂單編號：AA00000001\n姓名：王小明\n電話：0911000001\n需求：L號更改為XL號，運費到付'); ok('換貨照原本', v[0].type === '換貨' && v[0].order === 'AA00000001' && !v[0].ship, v[0]);
  v = await paste('AA00000001\n台北市測試路1號\n王小明\n0911000001\n麻煩幫忙再寄一次'); ok('自由格式照原本', v[0].order === 'AA00000001' && !v[0].ship, v[0]);
  v = await paste('AA00000001\n王小明\n0911000001\n新北市測試區測試街9號\n地址改這個，麻煩幫忙寄'); ok('有訂單編號、寫幫忙寄：不當成另外出貨', v[0].order === 'AA00000001' && !v[0].ship, v[0]);
  ok('沒有程式錯誤', !T.errs.length, T.errs); console.log(TMP); end();
})().catch(e => { console.log(e); process.exit(1); });
