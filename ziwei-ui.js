// 紫微斗數頁面：新增命盤表單、命盤列表、十二宮命盤、運限、AI 解盤。依賴 window.Ziwei 與 window.App（index.html 提供）。
(function () {
  const Z = window.Ziwei;
  const A = () => window.App;
  const $ = s => document.querySelector(s);
  const esc = s => A().esc(s);

  const CITIES = [["", "不校正"], ["121.52", "台北／新北"], ["121.74", "基隆"], ["121.75", "宜蘭"], ["121.30", "桃園"], ["120.97", "新竹"],
    ["120.82", "苗栗"], ["120.68", "台中"], ["120.54", "彰化"], ["120.69", "南投"], ["120.54", "雲林"], ["120.45", "嘉義"],
    ["120.21", "台南"], ["120.31", "高雄"], ["120.49", "屏東"], ["121.61", "花蓮"], ["121.15", "台東"], ["119.58", "澎湖"],
    ["118.32", "金門"], ["119.95", "馬祖"], ["custom", "其他（自填經度）"]];
  // 九宮格位置：巳午未申 / 辰□□酉 / 卯□□戌 / 寅丑子亥
  const AREA = { 5: [1, 1], 6: [1, 2], 7: [1, 3], 8: [1, 4], 9: [2, 4], 10: [3, 4], 11: [4, 4], 0: [4, 3], 1: [4, 2], 2: [4, 1], 3: [3, 1], 4: [2, 1] };
  const HUA_CLS = { 祿: "h-lu", 權: "h-quan", 科: "h-ke", 忌: "h-ji" };
  let calMode = "solar", timeMode = "exact";
  let selBranch = null, selYear = new Date().getFullYear();

  // ---------- 表單 ----------
  function initForm() {
    const f = $("#zf");
    if (f.dataset.ready) return;
    f.dataset.ready = "1";
    for (let i = 1; i <= 12; i++) f.lmonth.add(new Option(i + " 月", i));
    for (let i = 1; i <= 30; i++) f.lday.add(new Option(i < 11 ? "初" + "一二三四五六七八九十"[i - 1] : i < 20 ? "十" + "一二三四五六七八九"[i - 11] : i === 20 ? "二十" : i < 30 ? "廿" + "一二三四五六七八九"[i - 21] : "三十", i));
    Z.HOURS.forEach(h => f.hour.add(new Option(`${h.name}（${h.range}）`, h.idx)));
    f.hour.add(new Option("晚子時（23:00–23:59，算隔日子時）", 12));
    CITIES.forEach(([v, n]) => f.place.add(new Option(n, v)));
    $("#zCal").onclick = e => {
      const b = e.target.closest("button"); if (!b) return; calMode = b.dataset.m;
      $("#zCal").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b));
      $("#zSolar").hidden = calMode !== "solar"; $("#zLunar").hidden = calMode !== "lunar"; preview();
    };
    $("#zTime").onclick = e => {
      const b = e.target.closest("button"); if (!b) return; timeMode = b.dataset.m;
      $("#zTime").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b));
      $("#zExact").hidden = timeMode !== "exact"; $("#zHour").hidden = timeMode !== "hour"; preview();
    };
    f.place.onchange = () => { $("#zLonWrap").hidden = f.place.value !== "custom"; preview(); };
    f.addEventListener("input", preview);
    $("#zGo").onclick = submit;
  }
  function readForm() {
    const f = $("#zf");
    const inp = { name: f.name.value.trim(), gender: f.gender.value, calendar: calMode, question: f.question.value.trim(), lateZiNextDay: f.lateZi.checked };
    if (calMode === "solar") { if (!f.date.value) return null; inp.date = f.date.value; }
    else { const y = +f.lyear.value; if (!y) return null; inp.lunar = { year: y, month: +f.lmonth.value, day: +f.lday.value, leap: f.lleap.checked }; }
    if (timeMode === "exact") {
      if (!f.time.value) return null;
      inp.time = f.time.value; inp.dst = f.dst.checked;
      const lon = f.place.value === "custom" ? parseFloat(f.lon.value) : f.place.value ? parseFloat(f.place.value) : null;
      if (lon != null && !isNaN(lon)) inp.longitude = lon;
      inp.placeName = f.place.options[f.place.selectedIndex].text;
    } else inp.hourIdx = +f.hour.value;
    return inp;
  }
  function preview() {
    const inp = readForm(), box = $("#zPreview");
    $("#zGo").disabled = true;
    if (!inp) { box.textContent = "請填寫出生日期與時間"; return; }
    try {
      const c = Z.chart(inp);
      box.innerHTML = `國曆 ${c.solar.y}/${c.solar.m}/${c.solar.d}・農曆 ${esc(c.lunarText)}・${c.hourName}${c.timeInfo.corrected ? `（校正後 ${c.timeInfo.corrected}）` : ""}<br>${c.yinyang}・${c.juName}・命宮在${Z.BRANCHES[c.mingBranch]}`;
      $("#zGo").disabled = !inp.name;
      if (!inp.name) box.innerHTML += "<br><span style='color:var(--bad)'>請填寫姓名或暱稱</span>";
    } catch (e) { box.textContent = e.message; }
  }
  function submit() {
    const inp = readForm(); if (!inp || !inp.name) return;
    try { Z.chart(inp); } catch (e) { A().toast(e.message); return; }
    const rec = { id: A().uid(), createdAt: new Date().toISOString(), ...inp, aiText: "" };
    A().db.charts.push(rec); A().persist();
    const f = $("#zf"); f.name.value = ""; f.question.value = "";
    location.hash = "z=" + rec.id;
  }

  // ---------- 列表 ----------
  function renderList() {
    initForm(); preview();
    const list = A().db.charts.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    $("#zList").innerHTML = list.length ? list.map(r => {
      let c; try { c = Z.chart(r); } catch { return ""; }
      const ming = c.palaces[0];
      return `<li><a href="#z=${r.id}"><b>${esc(r.name)}</b>（${r.gender}）</a><div class="d">國曆 ${c.solar.y}/${c.solar.m}/${c.solar.d} ${c.hourName}・${c.juName}・命宮 ${ming.major.map(s => s.name).join("") || "空宮"}</div></li>`;
    }).join("") : `<li class="empty" style="list-style:none">還沒有命盤</li>`;
  }

  // ---------- 命盤 ----------
  const starHtml = (s, cls) => `<span class="${cls}">${s.name}${s.hua ? `<i class="${HUA_CLS[s.hua]}">${s.hua}</i>` : ""}</span>`;
  function cellHtml(p, c, h) {
    const [r, col] = AREA[p.branch];
    const sel = selBranch != null ? c.byBranch(selBranch) : null;
    const inSan = sel && (p === sel ? "sel" : sel.sanfang.includes(p.name) ? "san" : "");
    const tags = [];
    if (p.isShen) tags.push('<b class="tg shen">身</b>');
    if (h.decade === p) tags.push('<b class="tg dec">大限</b>');
    if (h.liuMing === p) tags.push('<b class="tg year">流年</b>');
    return `<div class="zc ${inSan || ""}" style="grid-area:${r}/${col}" data-b="${p.branch}">
      <div class="zmaj">${p.major.map(s => starHtml(s, "mj")).join("") || '<span class="empty-p">空宮</span>'}</div>
      <div class="zmin">${p.lucky.map(s => starHtml(s, "lk")).join("")}${p.sha.map(s => starHtml(s, "sh")).join("")}</div>
      <div class="zmisc">${p.minor.map(s => s.name).join(" ")}</div>
      <div class="zfoot"><span class="pn">${p.name}</span>${tags.join("")}<span class="gz">${p.gz}・${p.decade[0]}-${p.decade[1]}</span></div>
    </div>`;
  }
  function renderChart(id) {
    const r = A().db.charts.find(x => x.id === id);
    if (!r) { A().show("ziwei"); return; }
    let c;
    try { c = Z.chart(r); } catch (e) { A().toast(e.message); A().show("ziwei"); return; }
    const h = Z.horoscope(c, selYear);
    const pColor = p => p >= 60 ? "var(--good)" : p >= 40 ? "var(--mid)" : "var(--bad)";
    const mh = Z.monthlyHoroscope(c, selYear);
    const MN = ["正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];
    const ranked = mh.months.slice().sort((a, b) => b.index - a.index);
    const monthCard = `<div class="card" id="zMonth">
      <h2>${selYear} 流月運勢 <small>正月起於${Z.BRANCHES[mh.firstBranch]}宮</small></h2>
      <p style="margin:0 0 8px;font-size:14px"><b style="color:var(--good)">較好：</b>${ranked.slice(0, 3).map(x => MN[x.m - 1]).join("、")}　<b style="color:var(--bad)">要小心：</b>${ranked.slice(-3).reverse().map(x => MN[x.m - 1]).join("、")}</p>
      ${mh.months.map(x => `<details class="zm">
        <summary><span class="zm-h"><b>${MN[x.m - 1]}</b><span class="g">${x.from}–${x.to}・${x.palace.name}</span></span>
          <span class="zm-v"><span class="meter" style="flex:1;height:8px"><i style="width:${x.index}%;background:${x.index >= 58 ? "var(--good)" : x.index >= 48 ? "var(--mid)" : "var(--bad)"}"></i></span><b class="d" style="width:22px;text-align:right">${x.index}</b><span class="lk-${x.index >= 58 ? "g" : x.index >= 48 ? "m" : "b"}">${x.luck}</span></span></summary>
        <div class="zm-b">
          <p class="hint" style="margin:0">${x.gz}月・流月命宮在本命${x.palace.name}（${x.palace.gz}，主星：${x.palace.major.map(s => s.name).join("、") || "空宮"}），主題：${x.topic}${x.leapNote ? "。" + x.leapNote : ""}</p>
          <ul class="notes" style="margin-top:4px">${x.hua.map(hh => `<li><b class="${HUA_CLS[hh.hua]} hb">化${hh.hua}</b> ${hh.star} → ${hh.palace || "（不在盤上）"}</li>`).join("")}</ul>
          ${x.tips.length ? `<ul class="notes" style="margin-top:4px">${x.tips.map(t => `<li style="color:${t.good ? "var(--good)" : "var(--bad)"}">${esc(t.text)}</li>`).join("")}</ul>` : ""}
          <details style="margin-top:4px"><summary>指數怎麼算的</summary><ul class="factors">${x.why.map(w => `<li><span>${esc(w.t)}</span><span class="d ${w.v > 0 ? "pos" : w.v < 0 ? "neg" : ""}">${w.v > 0 ? "+" : ""}${w.v}</span></li>`).join("")}</ul></details>
        </div></details>`).join("")}
      <p class="hint">流月以「斗君」法定正月宮位（流年命宮起正月逆數至生月，再起子時順數至生時），每月順行一宮；流月四化以該月命宮宮干起。指數綜合流月四化、流年四化與宮位星曜加權，50 為中性。各派算法不同，詳細解讀可按下方「逐月分析」交給 AI。</p>
    </div>`;
    const sel = selBranch != null ? c.byBranch(selBranch) : c.palaces[0];
    const aiIdx = (String(r.aiText || "").match(/整體運勢指數[^0-9\n]{0,8}(\d{1,3})/) || [])[1];
    const sihuaLine = c.sihua.map((s, i) => `${s}化${"祿權科忌"[i]}`).join("、");
    const center = `<div class="zcenter" style="grid-area:2/2/4/4">
        <div class="zname">${esc(r.name)}</div>
        <div>${c.yinyang}・${c.zodiac}年・${c.juName}</div>
        <div>國曆 ${c.solar.y}/${c.solar.m}/${c.solar.d} ${c.hourName}</div>
        <div>農曆 ${esc(c.lunarText)}</div>
        <div>命主 ${c.mingZhu}・身主 ${c.shenZhu}</div>
        <div class="zsh">生年四化：${sihuaLine}</div>
        <div class="zsh">${selYear} ${h.gz}年・虛歲 ${h.age}</div>
      </div>`;
    const where = list => list.map(x => `<li><b class="${HUA_CLS[x.hua]} hb">化${x.hua}</b> ${x.star} → ${x.palace}</li>`).join("");
    $("#v-zchart").innerHTML = `
    <div class="card">
      <div class="row" style="align-items:center">
        <h2 style="margin:0">${esc(r.name)} 的命盤</h2>
        ${aiIdx ? `<span class="pill" style="flex:none">AI 整體指數 ${aiIdx}</span>` : ""}
      </div>
      <p class="hint">${c.timeInfo.notes.length ? "時間校正：" + esc(c.timeInfo.notes.join("；")) + "。" : ""}${r.time ? `出生時間 ${esc(r.time)}${c.timeInfo.corrected && c.timeInfo.corrected !== r.time ? `，校正後 ${c.timeInfo.corrected}` : ""}。` : "依時辰排盤。"}點選宮位可查看三方四正與詳細星曜。</p>
      <div class="row" style="align-items:center;margin-top:6px">
        <label style="flex:none;font-size:14px;color:var(--muted)">運限年份</label>
        <input type="number" id="zYear" value="${selYear}" min="1900" max="2100" inputmode="numeric" style="max-width:110px">
        <button class="btn alt sm" id="zThisYear" style="flex:none">今年</button>
      </div>
    </div>
    <div class="zgrid">${c.palaces.map(p => cellHtml(p, c, h)).join("")}${center}</div>
    <p class="hint" style="margin:6px 0 14px">圖例：<i class="h-lu hb">祿</i><i class="h-quan hb">權</i><i class="h-ke hb">科</i><i class="h-ji hb">忌</i>為生年四化；紅字主星、綠字吉星、灰字煞星；<b class="tg dec">大限</b><b class="tg year">流年</b>依上方年份標示。</p>

    <div class="card" id="zSel">
      <h2>${sel.name}（${sel.gz}） <small>三方四正：${sel.sanfang.join("、")}</small></h2>
      <div class="prob"><span class="num" style="color:${pColor(sel.index)}">${sel.index}</span><span class="lab">簡易吉煞指數（0～100）<br>本宮與三方四正吉星、煞星、四化加權</span></div>
      <div class="meter"><i style="width:${sel.index}%;background:${pColor(sel.index)}"></i></div>
      <ul class="notes">
        <li>主星：${sel.major.map(s => s.name + (s.hua ? "化" + s.hua : "")).join("、") || `空宮（借對宮${c.byBranch(sel.branch + 6).major.map(s => s.name).join("、") || "—"}）`}</li>
        <li>吉星：${sel.lucky.map(s => s.name + (s.hua ? "化" + s.hua : "")).join("、") || "—"}</li>
        <li>煞星：${sel.sha.map(s => s.name).join("、") || "—"}</li>
        <li>雜曜：${sel.minor.map(s => s.name).join("、") || "—"}</li>
        <li>大限 ${sel.decade[0]}～${sel.decade[1]} 歲・長生十二神：${sel.cs}${sel.isShen ? "・身宮所在" : ""}</li>
      </ul>
    </div>

    <div class="card">
      <h2>十二宮吉煞指數 <small>簡易加權，供參考</small></h2>
      <ul class="factors">${c.palaces.map(p => `<li class="zrow" data-b="${p.branch}"><span>${p.name}<span class="g" style="margin-left:6px">${p.major.map(s => s.name).join("") || "空宮"}</span></span><span style="display:flex;align-items:center;gap:8px;flex:0 0 52%"><span class="meter" style="flex:1;height:8px"><i style="width:${p.index}%;background:${pColor(p.index)}"></i></span><b class="d" style="width:28px;text-align:right">${p.index}</b></span></li>`).join("")}</ul>
      <p class="hint">算法：本宮吉星（六吉、祿存）各 +1、煞星（六煞）各 −1、化祿 +1.5、化權／化科 +1、化忌 −1.5、空宮 −0.5；對宮計 0.6 倍、三合宮各 0.4 倍，50 分為中性。未計主星廟陷，請以 AI 或專業判讀為準。</p>
    </div>

    <div class="card">
      <h2>${selYear} 年運限 <small>${h.gz}年・虛歲 ${h.age}</small></h2>
      ${h.decade ? `<p style="margin:0 0 4px"><b>大限</b>：${h.decade.name}（${h.decade.gz}，${h.decade.decade[0]}～${h.decade.decade[1]} 歲）・大限四化（${h.decadeStem}干）</p><ul class="notes" style="margin-top:0">${where(h.decadeSihua)}</ul>` : `<p class="hint">此年份尚未起運（${c.palaces[0].decade[0]} 歲起大限）。</p>`}
      <p style="margin:10px 0 4px"><b>流年命宮</b>：${h.liuMing.name}（${h.liuMing.gz}）・流年四化</p>
      <ul class="notes" style="margin-top:0">${where(h.yearSihua)}</ul>
    </div>

    ${monthCard}

    <div class="card">
      <h2>AI 解盤</h2>
      <label class="f"><span>想問的重點（選填）</span><textarea id="zQ" placeholder="例：適合轉換跑道嗎？2027 年感情運如何？">${esc(r.question || "")}</textarea></label>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin:-4px 0 10px">
        <button class="btn alt sm zqk" data-q="整體命格與今年運勢">整體</button>
        <button class="btn alt sm zqk" data-q="事業與財運">事業財運</button>
        <button class="btn alt sm zqk" data-q="感情與婚姻">感情</button>
        <button class="btn alt sm zqk" data-q="請逐月分析 ${selYear} 年每個月的運勢吉凶、趨吉避凶的方法與該注意的事">逐月分析</button>
      </div>
      <div class="row">
        <button class="btn red" id="zAiRun">${r.aiText ? "重新解盤" : "用 Claude 解盤"}</button>
        <button class="btn alt" id="zAiCopy">複製給 Claude</button>
      </div>
      <p class="status" id="zAiStatus">${A().settings().apiKey ? "" : "尚未設定 API 金鑰：可按「複製給 Claude」貼到 Claude App，或到「設定」填入金鑰。"}</p>
      <div class="ai-out" id="zAiOut">${r.aiText ? A().md(r.aiText) : ""}</div>
      <details style="margin-top:8px"><summary>手動貼上 AI 的回覆以存入紀錄</summary>
        <textarea id="zAiPaste" style="margin-top:8px"></textarea>
        <button class="btn alt sm" id="zAiPasteSave" style="margin-top:6px">儲存</button>
      </details>
    </div>
    <div class="row"><button class="btn alt" id="zBack">回命盤列表</button><button class="btn alt" id="zDel" style="color:var(--bad);border-color:var(--bad)">刪除命盤</button></div>`;

    document.querySelectorAll("#v-zchart .zc, #v-zchart .zrow").forEach(el => el.onclick = () => { selBranch = +el.dataset.b; renderChart(id); if (el.classList.contains("zc")) setTimeout(() => $("#zSel")?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 0); });
    $("#zYear").onchange = () => { const y = +$("#zYear").value; if (y >= 1900 && y <= 2100) { selYear = y; renderChart(id); } };
    $("#zThisYear").onclick = () => { selYear = new Date().getFullYear(); renderChart(id); };
    $("#zQ").onchange = () => { r.question = $("#zQ").value.trim(); A().persist(); };
    document.querySelectorAll(".zqk").forEach(b => b.onclick = () => { $("#zQ").value = b.dataset.q; r.question = b.dataset.q; A().persist(); });
    $("#zBack").onclick = () => { location.hash = ""; A().show("ziwei"); };
    $("#zDel").onclick = () => { if (confirm(`確定刪除「${r.name}」的命盤？`)) { A().db.charts = A().db.charts.filter(x => x.id !== r.id); A().persist(); location.hash = ""; A().show("ziwei"); } };
    $("#zAiCopy").onclick = () => { r.question = $("#zQ").value.trim(); A().persist(); A().copyText(SYSTEM_ZW + "\n\n---\n\n" + buildPrompt(r, c)).then(ok => A().toast(ok ? "已複製，貼到 Claude App 即可" : "複製失敗")); };
    $("#zAiPasteSave").onclick = () => { const t = $("#zAiPaste").value.trim(); if (!t) return; r.aiText = t; A().persist(); renderChart(id); A().toast("已存入紀錄"); };
    $("#zAiRun").onclick = async () => {
      r.question = $("#zQ").value.trim(); A().persist();
      const text = await A().streamClaude({ system: SYSTEM_ZW, prompt: buildPrompt(r, c), btn: $("#zAiRun"), status: $("#zAiStatus"), out: $("#zAiOut"), label: "Claude 正在解讀命盤" });
      if (text) { r.aiText = text; A().persist(); const st = $("#zAiStatus").textContent; renderChart(id); $("#zAiStatus").textContent = st; }
    };
    A().show("zchart");
  }

  // ---------- AI 提示詞 ----------
  const SYSTEM_ZW = `你是一位資深的紫微斗數老師，熟悉三合派安星與四化飛星的論法，用繁體中文（台灣用語）為命主解盤。

解盤原則：
1. 以提供的命盤為準（十四主星、六吉六煞、祿存天馬、雜曜、生年四化、大限、長生十二神皆已排好）；命盤未標主星廟旺利陷，請依你所知的星曜亮度自行判斷並納入分析。若發現排盤疑誤請指出。
2. 先論命宮、身宮與命主身主，看三方四正（命、財、官、遷）的主星組合、吉煞與四化，再論其他宮位。
3. 空宮要借對宮主星論，並說明力量較弱。
4. 四化要說明落宮的意義與彼此的牽動（如祿忌交會、化忌沖照）。
5. 大限看該十年的宮位與大限四化，流年看流年命宮與流年四化，並說明與本命的疊宮關係。
6. 程式提供的「簡易吉煞指數」只是機械加權，你要獨立判斷，可以推翻它。
7. 緊扣命主提出的問題；不渲染宿命或恐懼，不做醫療、法律、投資的保證，以趨吉避凶的建議作結。
8. 一定要用百分比或 0～100 分量化：整體運勢指數，以及事業、財運、感情、健康、人際五個面向的指數；若命主問了具體事件，再給出該事件的「成事機率」（5%～95%，以 5% 為單位）。
9. 若命主問到逐月或流月運勢，參考資料中的流月宮位與流月四化，逐月給出 0～100 指數、吉凶、該月重點與趨吉避凶的做法，並標出全年最好與最需小心的月份；逐月內容放在「大限與流年」之後、「問題回答」之內。

輸出格式（用 Markdown 標題與條列，不要用表格）：
## 命盤總評
（第一行固定寫：**整體運勢指數：XX/100**，接著逐行列出事業、財運、感情、健康、人際指數）
## 命宮與身宮
## 重點宮位
## 四化解析
## 大限與流年
## 問題回答
## 建議`;

  function buildPrompt(r, c) {
    const h = Z.horoscope(c, selYear);
    const mh = Z.monthlyHoroscope(c, selYear);
    const starsText = p => {
      const s = [...p.major.map(x => x.name + (x.hua ? `化${x.hua}` : "")), ...p.lucky.map(x => x.name + (x.hua ? `化${x.hua}` : "")), ...p.sha.map(x => x.name)];
      return (p.major.length ? "" : `（空宮，對宮主星：${c.byBranch(p.branch + 6).major.map(x => x.name).join("、") || "無"}）`) + (s.join("、") || "無主要星曜") + (p.minor.length ? `；雜曜：${p.minor.map(x => x.name).join("、")}` : "");
    };
    const lines = [
      `# 命主資料`,
      `稱呼：${r.name}　性別：${r.gender}（${c.yinyang}，大限${c.forward ? "順" : "逆"}行）`,
      `國曆：${c.solar.y}年${c.solar.m}月${c.solar.d}日 ${r.time ? r.time + (c.timeInfo.corrected && c.timeInfo.corrected !== r.time ? `（校正後 ${c.timeInfo.corrected}）` : "") : ""} ${c.hourName}${r.placeName ? `　出生地：${r.placeName}` : ""}`,
      `農曆：${c.lunarText} ${c.hourName}${c.lunar.leap ? `（閏月，以${c.monthUsed}月安星）` : ""}`,
      c.timeInfo.notes.length ? `時間校正：${c.timeInfo.notes.join("；")}` : "",
      `五行局：${c.juName}　命宮：${Z.BRANCHES[c.mingBranch]}　身宮：${Z.BRANCHES[c.shenBranch]}（${c.palaces.find(p => p.isShen).name}）　命主：${c.mingZhu}　身主：${c.shenZhu}`,
      `生年四化（${c.yearGz.charAt(0)}干）：${c.sihua.map((s, i) => `${s}化${"祿權科忌"[i]}`).join("、")}`,
      ``, `# 十二宮`,
      ...c.palaces.map(p => `- ${p.name}【${p.gz}】${p.isShen ? "（身宮）" : ""} 大限 ${p.decade[0]}-${p.decade[1]} 歲｜${p.cs}｜${starsText(p)}｜三方四正：${p.sanfang.join("、")}｜程式簡易吉煞指數 ${p.index}`),
      ``, `# ${selYear} 年運限（${h.gz}年，虛歲 ${h.age}）`,
      h.decade ? `大限：${h.decade.name}【${h.decade.gz}】${h.decade.decade[0]}-${h.decade.decade[1]} 歲；大限四化：${h.decadeSihua.map(x => `${x.star}化${x.hua}入${x.palace}`).join("、")}` : `尚未起大限`,
      `流年命宮：${h.liuMing.name}【${h.liuMing.gz}】；流年四化：${h.yearSihua.map(x => `${x.star}化${x.hua}入${x.palace}`).join("、")}`,
      ``, `# ${selYear} 年流月（斗君法，正月起於${Z.BRANCHES[mh.firstBranch]}宮；流月四化以流月命宮宮干起；指數為程式規則加權）`,
      ...mh.months.map(x => `- ${x.m}月（${x.gz}月，國曆 ${x.from}–${x.to}）流月命宮：${x.palace.name}【${x.palace.gz}】｜流月四化：${x.hua.map(hh => `${hh.star}化${hh.hua}入${hh.palace || "盤外"}`).join("、")}｜程式指數 ${x.index}（${x.luck}）${x.leapNote ? "｜" + x.leapNote : ""}`),
      ``, `# 想問的重點`, r.question || "（未指定，請做整體解盤，並著重上述運限年份）",
      ``, `請依上述命盤為我專業解盤。`,
    ];
    return lines.filter(l => l !== "").join("\n").replace(/\n# /g, "\n\n# ");
  }

  window.ZiweiUI = { renderList, renderChart };
})();
