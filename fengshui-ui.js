// 風水頁面：建立案場（量向、建造年、命主、九宮用途、巒頭）、報告（飛星盤、逐宮解說、座位、流年流月、八宅、AI）。
// 依賴 window.Fengshui、window.App、window.Ziwei。
(function () {
  const F = window.Fengshui;
  const A = () => window.App;
  const $ = s => document.querySelector(s);
  const esc = s => A().esc(s);
  const thisYear = () => { const d = new Date(); return (d.getMonth() < 1 || (d.getMonth() === 1 && d.getDate() < 4)) ? d.getFullYear() - 1 : d.getFullYear(); };
  const DIR_ORDER = [9, 2, 7, 6, 1, 8, 3, 4, 5]; // 南、西南、西、西北、北、東北、東、東南、中
  const GRID_S = [4, 9, 2, 3, 5, 7, 8, 1, 6]; // 南在上（傳統）
  const GRID_N = [6, 1, 8, 7, 5, 3, 2, 9, 4]; // 北在上（地圖）
  let kind = "office", northUp = false, selK = null, editId = null, yearSel = null, compassOn = false;

  // ---------- 表單 ----------
  function initForm() {
    const f = $("#ff");
    if (f.dataset.ready) return;
    f.dataset.ready = "1";
    $("#fsKind").onclick = e => { const b = e.target.closest("button"); if (!b) return; kind = b.dataset.k; renderKindParts(); };
    f.facing.addEventListener("input", updateFacingInfo);
    f.buildYear.addEventListener("input", updateFacingInfo);
    f.person.onchange = () => { $("#fsManual").hidden = f.person.value !== "manual"; };
    $("#fsCompass").onclick = startCompass;
    $("#fsRose").onclick = e => { const b = e.target.closest("button[data-d]"); if (!b) return; f.facing.value = b.dataset.d; stopCompass(); updateFacingInfo(); };
    $("#fsEra").onclick = e => { const b = e.target.closest("button[data-y]"); if (!b) return; f.buildYear.value = b.dataset.y; updateFacingInfo(); };
    $("#fsLock").onclick = () => { const v = $("#fsLive").dataset.v; if (v) { f.facing.value = (+v).toFixed(1); updateFacingInfo(); stopCompass(); A().toast("已鎖定 " + (+v).toFixed(1) + "°"); } };
    $("#fsGo").onclick = submit;
    f.year.value = thisYear();
    renderKindParts();
  }
  function renderKindParts() {
    const f = $("#ff");
    $("#fsKind").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.k === kind));
    const cur = readSectors();
    $("#fsSectors").innerHTML = DIR_ORDER.map(k => `<label class="fs-sec"><b>${F.PALACE_INFO[k].dir}<i>${F.PALACE_INFO[k].gua}</i></b>
      <select multiple data-k="${k}">${F.USAGES[kind].map(u => `<option ${cur[k] && cur[k].includes(u) ? "selected" : ""}>${u}</option>`).join("")}</select><span class="fs-pick">${cur[k] ? cur[k].map(esc).join("、") : "未設定"}</span></label>`).join("");
    document.querySelectorAll("#fsSectors select").forEach(sel => sel.onchange = () => { const v = [...sel.selectedOptions].map(o => o.value); sel.nextElementSibling.textContent = v.length ? v.join("、") : "未設定"; });
    const curChecks = readChecks();
    const groups = {};
    F.CHECKS[kind].forEach(c => { (groups[c.g] = groups[c.g] || []).push(c); });
    $("#fsChecks").innerHTML = Object.entries(groups).map(([g, list]) => `<p class="fs-g">${g}</p>${list.map(c => `<label class="fs-ck"><input type="checkbox" value="${c.id}" ${curChecks.includes(c.id) ? "checked" : ""}><span>${esc(c.t)}${c.v > 0 ? ' <b class="good-t">（加分）</b>' : ""}</span></label>`).join("")}`).join("");
    // 命主選單
    const charts = A().db.charts || [];
    const keep = f.person.value;
    f.person.innerHTML = `<option value="">不指定（不做八宅座位建議）</option>${charts.map(c => `<option value="z:${c.id}">紫微命盤：${esc(c.name)}（${c.gender}）</option>`).join("")}<option value="manual">手動輸入出生日期</option>`;
    if (keep && [...f.person.options].some(o => o.value === keep)) f.person.value = keep;
    $("#fsManual").hidden = f.person.value !== "manual";
  }
  const readSectors = () => { const o = {}; document.querySelectorAll("#fsSectors select").forEach(s => { const v = [...s.selectedOptions].map(x => x.value); if (v.length) o[s.dataset.k] = v; }); return o; };
  const readChecks = () => [...document.querySelectorAll("#fsChecks input:checked")].map(x => x.value);
  const DIR8 = d => ["北", "東北", "東", "東南", "南", "西南", "西", "西北"][Math.round(((d % 360) + 360) % 360 / 45) % 8];
  function updateFacingInfo() {
    const f = $("#ff"), d = parseFloat(f.facing.value), box = $("#fsFacingInfo");
    const by = +f.buildYear.value;
    document.querySelectorAll("#fsRose button[data-d]").forEach(b => b.setAttribute("aria-pressed", !isNaN(d) && +b.dataset.d === d));
    document.querySelectorAll("#fsEra button").forEach(b => b.classList.toggle("on", by && F.periodOf(+b.dataset.y) === F.periodOf(by)));
    const per = by > 1863 ? F.periodOf(by) : null;
    if (isNaN(d)) { box.textContent = "請選大門方向"; return; }
    const c = F.flyingChart(d, per || F.periodOf(thisYear()));
    const rough = [0, 45, 90, 135, 180, 225, 270, 315].includes(d);
    box.innerHTML = `大門朝<b>${DIR8(d)}</b>（${c.label}${rough ? "，以正方位估算" : `，${c.facingDeg.toFixed(1)}°`}）${per ? `・${per} 運宅` : ""}${rough ? `<br><span class="hint">大概方向就能分析；要更準可用羅盤量精確度數。</span>` : ""}${c.warnings.length ? `<br><span style="color:var(--bad)">${esc(c.warnings.join(" "))}</span>` : ""}`;
  }
  // 手機羅盤
  function onOrient(e) {
    let h = null;
    if (typeof e.webkitCompassHeading === "number") h = e.webkitCompassHeading;
    else if ((e.absolute || e.type === "deviceorientationabsolute") && e.alpha != null) h = (360 - e.alpha) % 360;
    if (h == null) return;
    const el = $("#fsLive");
    el.dataset.v = h;
    el.innerHTML = `${h.toFixed(1)}°<small>${F.mountainAt(h).name}向</small>`;
  }
  async function startCompass() {
    try {
      if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r !== "granted") { A().toast("未取得方向感測權限，請手動輸入度數"); return; }
      }
      if (typeof DeviceOrientationEvent === "undefined") { A().toast("此裝置不支援羅盤，請手動輸入度數"); return; }
      window.addEventListener("deviceorientationabsolute", onOrient);
      window.addEventListener("deviceorientation", onOrient);
      compassOn = true;
      $("#fsCompassBox").hidden = false;
      $("#fsLive").innerHTML = "讀取中…<small>請把手機平放</small>";
      setTimeout(() => { if (compassOn && !$("#fsLive").dataset.v) $("#fsLive").innerHTML = "讀不到方向<small>此瀏覽器可能不支援，請手動輸入</small>"; }, 4000);
    } catch { A().toast("無法啟動羅盤，請手動輸入度數"); }
  }
  function stopCompass() {
    window.removeEventListener("deviceorientationabsolute", onOrient);
    window.removeEventListener("deviceorientation", onOrient);
    compassOn = false; $("#fsCompassBox").hidden = true;
  }
  function personOf(rec) {
    if (!rec.person) return null;
    if (rec.person.startsWith("z:")) {
      const z = (A().db.charts || []).find(c => c.id === rec.person.slice(2));
      if (!z) return null;
      try { const c = window.Ziwei.chart(z); return { birth: `${c.solar.y}-${String(c.solar.m).padStart(2, "0")}-${String(c.solar.d).padStart(2, "0")}`, gender: z.gender, name: z.name }; } catch { return null; }
    }
    if (rec.person === "manual" && rec.birth) return { birth: rec.birth, gender: rec.gender, name: "命主" };
    return null;
  }
  function submit() {
    const f = $("#ff");
    const d = parseFloat(f.facing.value), by = +f.buildYear.value;
    if (isNaN(d) || d < 0 || d >= 360) { A().toast("請先選大門朝哪個方向"); return; }
    if (!(by >= 1864 && by <= 2100)) { A().toast("請選大約什麼時候建成"); return; }
    if (!f.name.value.trim()) f.name.value = kind === "home" ? "我的家" : "我的辦公室";
    const rec = {
      name: f.name.value.trim(), kind, facing: d, buildYear: by, year: +f.year.value || thisYear(),
      person: f.person.value, birth: f.birth.value, gender: f.gender.value, sectors: readSectors(), checks: readChecks(),
      notes: f.notes.value.trim(), question: "", aiText: "",
    };
    const list = A().db.fengshui;
    if (editId) { const old = list.find(x => x.id === editId); Object.assign(old, rec, { question: old.question, aiText: old.aiText }); A().persist(); location.hash = "f=" + editId; }
    else { rec.id = A().uid(); rec.createdAt = new Date().toISOString(); list.push(rec); A().persist(); location.hash = "f=" + rec.id; }
    editId = null; stopCompass();
  }
  function fillForm(rec) {
    const f = $("#ff");
    initForm();
    kind = rec.kind; f.name.value = rec.name; f.facing.value = rec.facing; f.buildYear.value = rec.buildYear; f.year.value = rec.year;
    f.notes.value = rec.notes || ""; f.birth.value = rec.birth || ""; f.gender.value = rec.gender || "男";
    renderKindParts();
    f.person.value = rec.person || ""; $("#fsManual").hidden = f.person.value !== "manual";
    document.querySelectorAll("#fsSectors select").forEach(s => { [...s.options].forEach(o => { o.selected = (rec.sectors[s.dataset.k] || []).includes(o.value); }); s.onchange(); });
    document.querySelectorAll("#fsChecks input").forEach(c => { c.checked = rec.checks.includes(c.value); });
    $("#ff details.adv").open = Object.keys(rec.sectors || {}).length > 0 || (rec.checks || []).length > 0 || !!rec.notes;
    $("#ff details.mini").open = ![0, 45, 90, 135, 180, 225, 270, 315].includes(rec.facing);
    updateFacingInfo();
  }

  function renderList() {
    initForm(); updateFacingInfo();
    $("#fsFormTitle").textContent = editId ? "修改風水案場" : "新增風水案場";
    const list = (A().db.fengshui || []).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    $("#fsList").innerHTML = list.length ? list.map(r => {
      let an; try { an = F.analyze(toInput(r)); } catch { return ""; }
      return `<li><a href="#f=${r.id}"><b>${esc(r.name)}</b>（${r.kind === "home" ? "住家" : "辦公室"}）</a><div class="d">${esc(an.chart.label)}・${an.period}運・${an.total} 分（${an.grade}）</div></li>`;
    }).join("") : `<li class="empty" style="list-style:none">還沒有案場</li>`;
  }
  const toInput = (r, year) => ({ kind: r.kind, facing: r.facing, buildYear: r.buildYear, year: year || r.year, person: personOf(r), sectors: r.sectors, checks: r.checks });

  // ---------- 報告 ----------
  const pColor = p => p >= 60 ? "var(--good)" : p >= 45 ? "var(--mid)" : "var(--bad)";
  const starCls = (s, cur) => { const t = F.timeliness(s, cur).v; return t >= 1.5 ? "st-w" : t >= 1 ? "st-g" : s === 5 || s === 2 ? "st-b" : t < 0 ? "st-d" : ""; };
  function renderReport(id) {
    const r = (A().db.fengshui || []).find(x => x.id === id);
    if (!r) { A().show("fengshui"); return; }
    const year = yearSel || r.year;
    const an = F.analyze(toInput(r, year));
    const P = k => an.palaces.find(p => p.k === k);
    const sel = P(selK || an.chart.xiang.palace);
    const cur = an.cur;
    const grid = (northUp ? GRID_N : GRID_S).map(k => {
      const p = P(k);
      return `<div class="fsc ${p.k === sel.k ? "sel" : ""}" data-k="${k}" style="--bgc:${p.k === 5 ? "var(--surface)" : `color-mix(in srgb, ${pColor(p.index)} 14%, var(--surface))`}">
        <div class="fsd">${p.info.dir}<i>${p.info.gua}${p.k === an.chart.xiang.palace ? "・向" : p.k === an.chart.zuo.palace ? "・坐" : ""}</i></div>
        <div class="fss"><span class="${starCls(p.s, cur)}" title="山星">${p.s}</span><span class="${starCls(p.x, cur)}" title="向星">${p.x}</span></div>
        <div class="fsy"><span>運${p.y}</span><span class="${p.a === 5 || p.a === 2 ? "yr-b" : ""}">年${p.a}</span></div>
        ${p.usages.length ? `<div class="fsu">${p.usages.map(esc).join("・")}</div>` : ""}
      </div>`;
    }).join("");
    const pats = an.chart.patterns;
    const yn = an.person ? Object.entries(an.person.dirs).sort((a, b) => ["生氣", "天醫", "延年", "伏位", "禍害", "六煞", "五鬼", "絕命"].indexOf(a[1]) - ["生氣", "天醫", "延年", "伏位", "禍害", "六煞", "五鬼", "絕命"].indexOf(b[1])) : [];
    const months = F.monthlyCenters(year);
    const y2 = F.annual(year);
    const summary = `${an.chart.label}，${an.period} 運宅（${an.cur === an.period ? "當運" : `現行 ${an.cur} 運`}），綜合 ${an.total} 分「${an.grade}」。${pats.length ? `格局為${pats.map(p => p.name).join("、")}。` : ""}${an.todo[0] ? `最優先：${an.todo[0].t.replace(/ → .*/, "")}` : ""}`;
    const lvIcon = { 3: "🔴", 2: "🟠", 1: "🟢" };
    const summaryShort = `大門朝${DIR8(an.chart.facingDeg)}（${an.chart.label}），${an.period} 運的${r.kind === "home" ? "房子" : "辦公室"}，整體「${an.grade}」。${pats.length ? `格局：${pats.map(p => p.name).join("、")}。` : ""}`;
    $("#v-fschart").innerHTML = `
    <div class="card">
      <div class="row" style="align-items:center"><h2 style="margin:0">${esc(r.name)}</h2><span class="pill" style="flex:none">${r.kind === "home" ? "住家" : "辦公室"}</span></div>
      <div class="prob" style="margin-top:10px"><span class="num" style="color:${pColor(an.total)}">${an.total}</span><span class="lab"><b style="color:${pColor(an.total)}">風水綜合指數・${an.grade}</b><br>${esc(an.chart.label)}・向 ${an.chart.facingDeg.toFixed(1)}°</span></div>
      <div class="meter"><i style="width:${an.total}%;background:${pColor(an.total)}"></i></div>
      <p style="margin:12px 0 0;font-size:15px">${esc(summaryShort)}</p>
      <p style="margin:12px 0 0"><b>先做這三件事</b></p>
      <ol class="quick3">${an.todo.slice(0, 3).map(t => `<li>${esc(t.t)}</li>`).join("") || "<li>目前沒有需要特別處理的項目，維持整潔明亮即可。</li>"}</ol>
      ${an.person ? `<div class="seatline">🪑 <b>${esc(personOf(r).name)}的座位：</b>坐<b>${an.seats[0].dir}區</b>，桌子面向<b>${an.faceDirs[0].dir}</b>${an.seats[1] ? `（次選：${an.seats[1].dir}區）` : ""}</div>` : `<div class="seatline">🪑 在「修改資料」選擇命主，就會告訴你坐哪裡、桌子面向哪裡。</div>`}
      <div class="meta">
        <span class="pill">${an.period} 運宅（${r.buildYear}）</span><span class="pill">${F.houseGroup(an.chart.zuo.palace)}・${F.PALACE_INFO[an.chart.zuo.palace].gua}宅</span>
        ${an.person ? `<span class="pill">${esc(personOf(r).name)}：${an.person.name}（${an.person.group}）</span>` : ""}
        <span class="pill">${an.chart.mode}</span>
      </div>
      ${an.chart.warnings.length ? `<p class="hint" style="color:var(--bad)">${esc(an.chart.warnings.join(" "))}</p>` : ""}
      <div class="row" style="align-items:center;margin-top:10px">
        <label style="flex:none;font-size:14px;color:var(--muted)">流年</label>
        <input type="number" id="fsYear" value="${year}" min="1900" max="2100" inputmode="numeric" style="max-width:110px">
        <button class="btn alt sm" id="fsEdit" style="flex:none">修改資料</button>
      </div>
      <details style="margin-top:10px"><summary>指數怎麼算的</summary><ul class="factors">${an.comp.map(c => `<li><span>${esc(c.t)}</span><span class="d ${c.v > 0 ? "pos" : c.v < 0 ? "neg" : ""}">${c.v > 0 ? "+" : ""}${c.v}</span></li>`).join("")}</ul><p class="hint">以 62 分為基準，加上玄空格局、向首與坐山星曜旺衰、宅運、宅命相配、空亡、巒頭與用途配置。</p></details>
    </div>

    <div class="card">
      <h2>九宮飛星盤 <small><button class="btn alt sm" id="fsFlip">${northUp ? "改成南在上" : "改成北在上"}</button></small></h2>
      <div class="fsgrid">${grid}</div>
      <p class="hint">每格大字左為山星（管人丁、健康）、右為向星（管財運、事業）；小字為運星與 ${year} 年流年星。顏色：<span class="st-w">當旺／生氣</span>、<span class="st-g">次生氣</span>、<span class="st-d">衰死</span>、<span class="st-b">二黑五黃</span>。格子底色越綠越吉、越紅越需化解。${northUp ? "北在上（同地圖）" : "南在上（傳統羅盤盤面）"}。點格子看詳解。</p>
      <p class="hint">${esc(an.chart.sVia)}（山星）；${esc(an.chart.xVia)}（向星）。</p>
    </div>

    <div class="card" id="fsSel">
      <h2>${sel.info.dir}・${sel.info.gua}宮 <small>${sel.k === 5 ? "中宮" : `山${sel.s} 向${sel.x} 運${sel.y} 年${sel.a}`}</small></h2>
      ${sel.k === 5 ? "" : `<div class="prob"><span class="num" style="color:${pColor(sel.index)}">${sel.index}</span><span class="lab">此方位吉凶指數（0～100）${sel.younian ? `<br>對命主為「${sel.younian}」方：${F.YOUNIAN_DESC[sel.younian]}` : ""}</span></div>
      <div class="meter"><i style="width:${sel.index}%;background:${pColor(sel.index)}"></i></div>`}
      <ul class="notes">
        <li>山星 ${F.STAR[sel.s].name}（${sel.ts.label}）：${F.STAR[sel.s].nature}</li>
        <li>向星 ${F.STAR[sel.x].name}（${sel.tx.label}）：${F.STAR[sel.x].nature}</li>
        <li>山向組合 ${sel.s}・${sel.x}：<span style="color:${sel.combo.good === true ? "var(--good)" : sel.combo.good === false ? "var(--bad)" : "inherit"}">${esc(sel.combo.text)}</span></li>
        <li>${year} 年流年星 ${F.STAR[sel.a].name}${sel.a === 5 || sel.a === 2 ? "：今年此方位忌動土、裝修，宜靜不宜動" : ""}</li>
        ${sel.useNotes.map(n => `<li style="color:${n.ok === true ? "var(--good)" : n.ok === false ? "var(--bad)" : "inherit"}">${esc(n.t)}</li>`).join("")}
      </ul>
      ${sel.remedies.length ? `<p style="margin:8px 0 2px"><b>化解／催旺建議</b></p><ul class="notes" style="margin-top:0">${sel.remedies.map(m => `<li>用「${m.wx}」${esc(m.why)}：${F.WX_ITEM[m.wx]}；顏色宜${F.WX_COLOR[m.wx]}</li>`).join("")}</ul>` : ""}
      ${sel.tx.v >= 1.5 ? `<p class="hint">向星${sel.tx.label}：宜動、宜明亮、宜開闊，適合入口、走道、業務或流動水景。</p>` : ""}
      ${sel.ts.v >= 1.5 ? `<p class="hint">山星${sel.ts.label}：宜靜、宜有實牆或高櫃，適合主管與需要專注的座位。</p>` : ""}
    </div>

    <details class="more"><summary>展開完整分析（改善清單、座位、八宅、流年流月、格局）</summary>
    <div class="card" id="fsTodo">
      <h2>改善清單 <small>依優先順序</small></h2>
      <ul class="todo">${an.todo.map(t => `<li><span>${lvIcon[t.lv]}</span><span>${esc(t.t)}</span></li>`).join("") || "<li>目前沒有需要特別處理的項目。</li>"}</ul>
      <p class="hint">🔴 優先處理　🟠 建議調整　🟢 可善用的好位置</p>
    </div>

    ${an.person ? `<div class="card">
      <h2>座位建議 <small>${esc(personOf(r).name)}・${an.person.name}</small></h2>
      <ol class="seats">${an.seats.slice(0, 3).map((s, i) => `<li><b>${i === 0 ? "首選" : i === 1 ? "次選" : "第三"}：${s.dir}區</b>（${s.younian}方・山星${s.p.s}${s.p.ts.label}${s.p.a === 5 || s.p.a === 2 ? `・今年${F.STAR[s.p.a].short}到，需化解` : ""}）</li>`).join("")}</ol>
      <p style="margin:6px 0"><b>辦公桌面向：</b>${an.faceDirs.map(f => `${f.dir}（${f.n}）`).join("、")}，三者擇一，以首選「${an.faceDirs[0].dir}」最佳。</p>
      <p class="hint">座位原則：背後有實牆（有靠）、看得到門但不正對門、頭上無樑、不背對窗；以上方位以辦公室（或住家）的中心點，用羅盤劃分八方。避開：${an.seats.slice(-2).map(s => `${s.dir}（${s.younian}）`).join("、")}。</p>
    </div>
    <div class="card">
      <h2>八宅方位 <small>${an.person.name}・${an.person.group}・宅為${F.houseGroup(an.chart.zuo.palace)}</small></h2>
      <ul class="factors">${yn.map(([k, n]) => `<li><span>${F.PALACE_INFO[k].dir}<span class="g" style="margin-left:6px">${F.YOUNIAN_DESC[n]}</span></span><b class="d ${["生氣", "天醫", "延年", "伏位"].includes(n) ? "pos" : "neg"}">${n}</b></li>`).join("")}</ul>
      <p class="hint">${F.houseGroup(an.chart.zuo.palace).slice(0, 2) === an.person.group.slice(0, 2) ? "宅命相配，住（用）起來較順。" : "宅命不配：不必搬家，重點是把個人座位、床位與辦公桌面向放在自己的吉方。"}</p>
    </div>` : `<div class="card"><h2>座位建議</h2><p class="hint" style="margin:0">在「修改資料」選擇命主（可用紫微命盤），就會依命卦、飛星與流年推薦座位與辦公桌面向。</p></div>`}

    <div class="card">
      <h2>${year} 年流年注意 <small>立春起算・中宮${F.STAR[y2.center].short}</small></h2>
      <ul class="notes">
        <li style="color:var(--bad)">五黃（最凶）：${F.PALACE_INFO[y2.wuhuang].dir}——忌動土、敲牆、施工，放金屬化解。</li>
        <li style="color:var(--bad)">二黑病符：${F.PALACE_INFO[y2.erhei].dir}——注意健康，避免久坐，放金屬擺件。</li>
        <li>三碧是非：${F.PALACE_INFO[y2.sanbi].dir}——防口舌官非，宜用紅色物品、少放綠植。</li>
        <li>七赤破軍：${F.PALACE_INFO[y2.qichi].dir}——防盜防損失，保持門窗與財物安全。</li>
        <li>太歲：${F.PALACE_INFO[y2.taisui.palace].dir}（${y2.taisui.mountain}）・歲破：${F.PALACE_INFO[y2.suipo.palace].dir}（${y2.suipo.mountain}）・三煞：${F.PALACE_INFO[y2.sansha].dir}——這三方今年避免大動工，座位不宜正對歲破、背靠三煞。</li>
      </ul>
      <p style="margin:10px 0 4px"><b>每月五黃、二黑方位</b>（節氣月）</p>
      <ul class="factors">${months.map(m => `<li><span>${m.month}<span class="g" style="margin-left:6px">${m.range}</span></span><span style="font-size:13px">五黃<b style="color:var(--bad)">${F.PALACE_INFO[m.wuhuang].dir}</b>・二黑${F.PALACE_INFO[m.erhei].dir}</span></li>`).join("")}</ul>
      <p class="hint">流月五黃與流年五黃同宮的月份最需避開該方位施工與重大活動。</p>
    </div>

    ${pats.length ? `<div class="card"><h2>玄空格局</h2><ul class="pats">${pats.map(x => `<li><b class="pt ${x.good === true ? "pt-g" : x.good === false ? "pt-b" : "pt-m"}">${x.name}</b><span>${esc(x.desc)}</span></li>`).join("")}</ul>${an.period !== an.cur ? `<p class="hint">本宅為 ${an.period} 運宅，已進入 ${an.cur} 運；若格局失運，可考慮在 ${an.cur} 運期間大修（換大門、天花、地板並停工後重新入住）以「換運」。</p>` : ""}</div>` : ""}

    </details>

    <div class="card">
      <h2>AI 風水解析</h2>
      <label class="f"><span>想問的重點（選填）</span><textarea id="fsQ" placeholder="例：老闆座位怎麼安排最好？財位要放什麼？今年要注意什麼？">${esc(r.question || "")}</textarea></label>
      <div class="row">
        <button class="btn red" id="fsAiRun">${r.aiText ? "重新解析" : "用 Claude 解析"}</button>
        <button class="btn alt" id="fsAiCopy">複製給 Claude</button>
      </div>
      <p class="status" id="fsAiStatus">${A().settings().apiKey ? "" : "尚未設定 API 金鑰：可按「複製給 Claude」貼到 Claude App。"}</p>
      <div class="ai-out" id="fsAiOut">${r.aiText ? A().md(r.aiText) : ""}</div>
      <details style="margin-top:8px"><summary>手動貼上 AI 的回覆以存入紀錄</summary>
        <textarea id="fsAiPaste" style="margin-top:8px"></textarea>
        <button class="btn alt sm" id="fsAiPasteSave" style="margin-top:6px">儲存</button>
      </details>
    </div>
    <p class="hint" style="margin:0 0 12px">說明：理氣依玄空飛星（下卦／替卦）與八宅；巒頭（形勢）影響往往大於理氣，實地環境請以勾選項目為準。手機羅盤易受金屬與電器干擾，重要決定建議用實體羅盤複核度數。</p>
    <div class="row"><button class="btn alt" id="fsBack">回案場列表</button><button class="btn alt" id="fsDel" style="color:var(--bad);border-color:var(--bad)">刪除案場</button></div>`;

    document.querySelectorAll("#v-fschart .fsc").forEach(el => el.onclick = () => { selK = +el.dataset.k; renderReport(id); setTimeout(() => $("#fsSel")?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 0); });
    $("#fsFlip").onclick = () => { northUp = !northUp; renderReport(id); };
    $("#fsYear").onchange = () => { const y = +$("#fsYear").value; if (y >= 1900 && y <= 2100) { yearSel = y; renderReport(id); } };
    $("#fsEdit").onclick = () => { editId = r.id; fillForm(r); location.hash = ""; A().show("fengshui"); };
    $("#fsBack").onclick = () => { location.hash = ""; A().show("fengshui"); };
    $("#fsDel").onclick = () => { if (confirm(`確定刪除「${r.name}」？`)) { A().db.fengshui = A().db.fengshui.filter(x => x.id !== r.id); A().persist(); location.hash = ""; A().show("fengshui"); } };
    $("#fsQ").onchange = () => { r.question = $("#fsQ").value.trim(); A().persist(); };
    $("#fsAiCopy").onclick = () => { r.question = $("#fsQ").value.trim(); A().persist(); A().copyText(SYSTEM_FS + "\n\n---\n\n" + buildPrompt(r, an)).then(ok => A().toast(ok ? "已複製，貼到 Claude App 即可" : "複製失敗")); };
    $("#fsAiPasteSave").onclick = () => { const t = $("#fsAiPaste").value.trim(); if (!t) return; r.aiText = t; A().persist(); renderReport(id); A().toast("已存入紀錄"); };
    $("#fsAiRun").onclick = async () => {
      r.question = $("#fsQ").value.trim(); A().persist();
      const text = await A().streamClaude({ system: SYSTEM_FS, prompt: buildPrompt(r, an), btn: $("#fsAiRun"), status: $("#fsAiStatus"), out: $("#fsAiOut"), label: "Claude 正在勘察風水" });
      if (text) { r.aiText = text; A().persist(); const st = $("#fsAiStatus").textContent; renderReport(id); $("#fsAiStatus").textContent = st; }
    };
    A().show("fschart");
  }

  const SYSTEM_FS = `你是一位資深的陽宅風水師，精通玄空飛星（下卦、替卦、城門訣、七星打劫）、八宅與巒頭形勢，並熟悉辦公室與住家的實務規劃。用繁體中文（台灣用語）回答。

原則：
1. 以提供的飛星盤、八宅資料與巒頭勾選為準；若發現盤局疑誤（例如兼向、空亡判斷）請指出。
2. 巒頭優先於理氣：先處理沖、煞、靠、樑壓、動線等形勢問題，再談飛星催旺與化解。
3. 「山管人丁、水管財」：向星旺處宜動、宜明亮、宜水或入口；山星旺處宜靜、宜實牆高櫃與座位。
4. 依現行元運判斷星曜旺衰；宅運失運時說明換運的條件與做法。
5. 給出具體可執行的建議：放在哪個方位、什麼物品、顏色、大小、何時放、何時避免施工；座位要寫清楚坐哪一區、面向哪一方。
6. 化解以低成本、安全為先（不渲染恐懼、不推銷昂貴物品；電器、明火、電線安全優先）；不做健康、法律、投資保證。
7. 用 0～100 分量化：風水綜合指數，以及財運、事業、健康、人和四個面向。

輸出格式（用 Markdown 標題與條列，不要用表格）：
## 總評
（第一行固定寫：**風水綜合指數：XX/100**，接著逐行列出財運、事業、健康、人和指數，再用一句話總結）
## 坐向與格局
## 九宮逐一解析
## 座位與動線規劃
## 流年流月注意
## 化解與催旺清單
## 優先順序（先做哪三件事）`;

  function buildPrompt(r, an) {
    const L = [
      `# 案場資料`,
      `名稱：${r.name}　類型：${r.kind === "home" ? "住家" : "辦公室"}`,
      `坐向：${an.chart.label}，向 ${an.chart.facingDeg.toFixed(1)}°（${F.YUAN[an.chart.xiang.yuan]}，${an.chart.mode}）${an.chart.warnings.length ? "；" + an.chart.warnings.join(" ") : ""}`,
      `建成／入住：${r.buildYear} 年，${an.period} 運宅；分析年份 ${an.year}（現行 ${an.cur} 運）`,
      `宅卦：${F.PALACE_INFO[an.chart.zuo.palace].gua}宅（${F.houseGroup(an.chart.zuo.palace)}）`,
      an.person ? `命主：${personOf(r).name}，出生 ${personOf(r).birth}，${personOf(r).gender}，${an.person.name}（${an.person.group}）；吉方：${["生氣", "天醫", "延年", "伏位"].map(n => n + F.PALACE_INFO[an.person.younian[["生氣", "天醫", "延年", "伏位", "禍害", "六煞", "五鬼", "絕命"].indexOf(n)]].dir).join("、")}` : "命主：未指定",
      `飛星起法：${an.chart.sVia}（山星）；${an.chart.xVia}（向星）`,
      `玄空格局：${an.chart.patterns.map(p => p.name).join("、") || "無特殊格局"}`,
      ``, `# 九宮飛星（山星／向星／運星／${an.year} 年流年星）與用途`,
      ...an.palaces.map(p => `- ${p.info.dir}（${p.info.gua}）：山${p.s}${p.ts.label}・向${p.x}${p.tx.label}・運${p.y}・年${p.a}｜${p.combo.text}｜用途：${p.usages.join("、") || "未標示"}${p.younian ? `｜命主${p.younian}方` : ""}｜程式指數 ${p.index}`),
      ``, `# 流年 ${an.year}`,
      `五黃${F.PALACE_INFO[an.annual.wuhuang].dir}、二黑${F.PALACE_INFO[an.annual.erhei].dir}、三碧${F.PALACE_INFO[an.annual.sanbi].dir}、七赤${F.PALACE_INFO[an.annual.qichi].dir}；太歲${F.PALACE_INFO[an.annual.taisui.palace].dir}、歲破${F.PALACE_INFO[an.annual.suipo.palace].dir}、三煞${F.PALACE_INFO[an.annual.sansha].dir}`,
      `流月五黃：${F.monthlyCenters(an.year).map(m => `${m.month}${F.PALACE_INFO[m.wuhuang].dir}`).join("、")}`,
      ``, `# 巒頭（現場勾選）`,
      ...(an.checked.length ? an.checked.map(c => `- ${c.t}`) : ["- 未勾選任何項目"]),
      r.notes ? `\n# 補充說明\n${r.notes}` : "",
      ``, `# 程式初判`, `綜合 ${an.total} 分（${an.grade}）；座位推薦：${an.seats.slice(0, 3).map(s => `${s.dir}(${s.younian})`).join("、") || "未指定命主"}；面向：${an.faceDirs.map(f => f.dir + "(" + f.n + ")").join("、") || "—"}`,
      ``, `# 想問的重點`, r.question || "（未指定，請完整勘察並提出改善與座位規劃）",
      ``, `請依上述資料為我做專業的風水分析與建議。`,
    ];
    return L.filter(x => x !== "").join("\n").replace(/\n# /g, "\n\n# ");
  }

  window.FengshuiUI = { renderList, renderReport, stopCompass };
})();
