// 陽宅風水引擎：玄空飛星（下卦／替卦）、流年流月飛星、八宅命卦、巒頭檢核、宮位用途評估與座位建議。
// 純函式，無外部依賴；流月日期可選用 window.IChing.calendar（engine.js）換算節氣月。
(function (root) {
  const mod = (a, n) => ((a % n) + n) % n;

  // ---------- 二十四山 ----------
  // [山名, 洛書宮數, 元龍(0地 1天 2人), 陽?, 中心度數, 替星]
  const MOUNTAINS = [
    ["壬", 1, 0, true, 345, 2], ["子", 1, 1, false, 0, 1], ["癸", 1, 2, false, 15, 1],
    ["丑", 8, 0, false, 30, 7], ["艮", 8, 1, true, 45, 7], ["寅", 8, 2, true, 60, 9],
    ["甲", 3, 0, true, 75, 1], ["卯", 3, 1, false, 90, 2], ["乙", 3, 2, false, 105, 2],
    ["辰", 4, 0, false, 120, 6], ["巽", 4, 1, true, 135, 6], ["巳", 4, 2, true, 150, 6],
    ["丙", 9, 0, true, 165, 7], ["午", 9, 1, false, 180, 9], ["丁", 9, 2, false, 195, 9],
    ["未", 2, 0, false, 210, 2], ["坤", 2, 1, true, 225, 2], ["申", 2, 2, true, 240, 1],
    ["庚", 7, 0, true, 255, 9], ["酉", 7, 1, false, 270, 7], ["辛", 7, 2, false, 285, 7],
    ["戌", 6, 0, false, 300, 6], ["乾", 6, 1, true, 315, 6], ["亥", 6, 2, true, 330, 6],
  ].map(([name, palace, yuan, yang, deg, tiStar]) => ({ name, palace, yuan, yang, deg, tiStar }));
  const YUAN = ["地元龍", "天元龍", "人元龍"];
  const PALACE_INFO = {
    1: { gua: "坎", dir: "北", wx: "水" }, 2: { gua: "坤", dir: "西南", wx: "土" }, 3: { gua: "震", dir: "東", wx: "木" },
    4: { gua: "巽", dir: "東南", wx: "木" }, 5: { gua: "中", dir: "中宮", wx: "土" }, 6: { gua: "乾", dir: "西北", wx: "金" },
    7: { gua: "兌", dir: "西", wx: "金" }, 8: { gua: "艮", dir: "東北", wx: "土" }, 9: { gua: "離", dir: "南", wx: "火" },
  };
  const PATH = [5, 6, 7, 8, 9, 1, 2, 3, 4]; // 飛星順序：中→乾→兌→艮→離→坎→坤→震→巽
  const mountainAt = deg => {
    const d = mod(deg, 360);
    const i = Math.floor(mod(d - 337.5, 360) / 15); // 0 = 壬（337.5°–352.5°）
    return MOUNTAINS[i];
  };
  const mountainOf = (palace, yuan) => MOUNTAINS.find(m => m.palace === palace && m.yuan === yuan);

  // ---------- 九星 ----------
  const STAR = {
    1: { name: "一白貪狼", wx: "水", short: "一白", nature: "官貴、事業、人緣" },
    2: { name: "二黑巨門", wx: "土", short: "二黑", nature: "病符；得令主田產、穩定" },
    3: { name: "三碧祿存", wx: "木", short: "三碧", nature: "是非、官訟；得令主開創" },
    4: { name: "四綠文曲", wx: "木", short: "四綠", nature: "文昌、考試、桃花" },
    5: { name: "五黃廉貞", wx: "土", short: "五黃", nature: "災煞，最忌動土" },
    6: { name: "六白武曲", wx: "金", short: "六白", nature: "權威、偏財、貴人" },
    7: { name: "七赤破軍", wx: "金", short: "七赤", nature: "口才；失令主劫盜、口舌" },
    8: { name: "八白左輔", wx: "土", short: "八白", nature: "正財、置產、穩健" },
    9: { name: "九紫右弼", wx: "火", short: "九紫", nature: "喜慶、名聲、人氣" },
  };
  const WX_SHENG = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
  const WX_KE = { 木: "土", 土: "水", 水: "火", 火: "金", 金: "木" };
  const WX_COLOR = { 金: "白、金、銀色", 水: "黑、深藍", 木: "綠色", 火: "紅、紫、橘色", 土: "黃、咖啡、米色" };
  const WX_ITEM = {
    金: "銅葫蘆、六帝錢、金屬擺件或銅製風鈴", 水: "流動水景、魚缸或水培植物（保持乾淨流動）",
    木: "健康綠色植物（闊葉、常綠）", 火: "常亮暖色燈、紅色或紫色擺飾", 土: "陶瓷、石材或黃水晶擺件",
  };

  function periodOf(year) { // 三元九運（以年概算，每運二十年）
    const p = Math.floor((year - 1864) / 20) % 9 + 1;
    return p;
  }
  const PERIOD_RANGE = p => { const start = 1864 + (p - 1) * 20; return [start, start + 19]; };
  // 星曜當令與否（以分析當下的元運為準）
  function timeliness(star, cur) {
    if (star === 5) return { v: -2, label: "五黃煞" };
    const d = mod(star - cur, 9);
    if (d === 0) return { v: 2, label: "當旺" };
    if (d === 1) return { v: 1.5, label: "生氣" };
    if (d === 2) return { v: 1, label: "次生氣" };
    if (d === 8) return { v: 0.3, label: "退氣" };
    if (d === 7) return { v: -0.5, label: "衰氣" };
    return { v: -1, label: "死氣" };
  }

  // ---------- 玄空飛星 ----------
  function fly(center, forward) {
    const g = {};
    PATH.forEach((pal, i) => { g[pal] = forward ? mod(center - 1 + i, 9) + 1 : mod(center - 1 - i, 9) + 1; });
    return g;
  }
  // 由運盤某宮之星，求入中之星與順逆（下卦／替卦）
  function starFor(yunStar, refMountain, useTi) {
    if (yunStar === 5) return { star: 5, forward: refMountain.yang, via: `五黃入中，依${refMountain.name}山陰陽` };
    const m = mountainOf(yunStar, refMountain.yuan);
    const star = useTi ? m.tiStar : yunStar;
    return { star, forward: m.yang, via: `${yunStar}到${PALACE_INFO[yunStar].gua}宮${YUAN[m.yuan]}${m.name}（${m.yang ? "陽順" : "陰逆"}）${useTi && star !== yunStar ? `，替星${star}` : ""}` };
  }
  function flyingChart(facingDeg, period, opts = {}) {
    const xiang = mountainAt(facingDeg), zuo = mountainAt(facingDeg + 180);
    const off = mod(facingDeg - xiang.deg + 180, 360) - 180;
    const absOff = Math.abs(off);
    const neighbor = mountainAt(xiang.deg + (off >= 0 ? 15 : -15));
    const mode = opts.mode || (absOff > 4.5 ? "替卦" : "下卦");
    const yun = fly(period, true);
    const sStar = starFor(yun[zuo.palace], zuo, mode === "替卦");
    const xStar = starFor(yun[xiang.palace], xiang, mode === "替卦");
    const shan = fly(sStar.star, sStar.forward), xi = fly(xStar.star, xStar.forward);
    const warnings = [];
    if (absOff > 6) warnings.push(neighbor.palace !== xiang.palace ? `大空亡（出卦）：向度緊鄰${xiang.name}與${neighbor.name}之卦界，氣場駁雜，最不宜；建議調整大門或座向角度。` : `小空亡：向度緊鄰${xiang.name}、${neighbor.name}兩山交界，吉凶難以發揮，建議微調角度。`);
    else if (absOff > 4.5) warnings.push(`兼向：${xiang.name}兼${neighbor.name} ${absOff.toFixed(1)}°，依法改用替卦起星。`);
    const res = {
      facingDeg: mod(facingDeg, 360), period, mode, xiang, zuo, neighbor, off, warnings,
      sittingDeg: mod(facingDeg + 180, 360),
      label: `${zuo.name}山${xiang.name}向${absOff > 4.5 ? `兼${mountainAt(zuo.deg + (off >= 0 ? 15 : -15)).name}${neighbor.name}` : ""}`,
      yun, shan, xi, sVia: sStar.via, xVia: xStar.via,
    };
    res.patterns = chartPatterns(res);
    return res;
  }
  function chartPatterns(c) {
    const p = c.period, out = [];
    const zp = c.zuo.palace, xp = c.xiang.palace;
    const add = (name, good, desc, score) => out.push({ name, good, desc, score });
    const sz = c.shan[zp], sx = c.shan[xp], xz = c.xi[zp], xx = c.xi[xp];
    if (sz === p && xx === p) add("旺山旺向", true, "山星當運到坐、向星當運到向，丁財兩旺的上格。", 15);
    else if (sx === p && xz === p) add("上山下水", false, "山星當運跑到向方、向星當運跑到坐方，主丁財兩失；需靠巒頭（向方有山、坐方有水）或換運補救。", -15);
    else if (sx === p && xx === p) add("雙星到向", null, "山向兩旺星同到向首：旺財，人丁需向方有靠（高物、實牆）才全美。", 8);
    else if (sz === p && xz === p) add("雙星到坐", null, "山向兩旺星同到坐方：旺人丁，財運需坐方有水、空間或通道引動。", 5);
    const isFu = g => PATH.every((pal, i) => g[pal] === mod(4 + i, 9) + 1);
    const isFan = g => PATH.every((pal, i) => g[pal] === mod(4 - i, 9) + 1);
    if (isFu(c.shan) || isFu(c.xi)) add("伏吟", false, `${isFu(c.shan) ? "山盤" : "向盤"}五黃入中順飛與洛書本位重疊，主停滯、反覆，宜化煞並以巒頭補救。`, -10);
    if (isFan(c.shan) || isFan(c.xi)) add("反吟", false, `${isFan(c.shan) ? "山盤" : "向盤"}五黃入中逆飛，與洛書對沖，主波折、意外。`, -10);
    const pal9 = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    if (pal9.every(k => (c.shan[k] + c.yun[k]) % 10 === 0) || pal9.every(k => (c.xi[k] + c.yun[k]) % 10 === 0)) add("合十", true, "全盤山星或向星與運星合十，通氣有情，吉。", 8);
    const san = k => [c.yun[k], c.shan[k], c.xi[k]].map(x => x % 3).every((v, _, a) => v === a[0]);
    if (pal9.every(san)) add("父母三般卦", true, "九宮皆成一四七、二五八、三六九，通氣通運，可補三元。", 8);
    const lian = k => { const s = [c.yun[k], c.shan[k], c.xi[k]].sort((a, b) => a - b); return (s[1] - s[0] === 1 && s[2] - s[1] === 1) || s.join() === "1,8,9" || s.join() === "1,2,9"; };
    if (pal9.every(lian)) add("連珠三般卦", true, "九宮運、山、向三星連珠，氣運通達。", 8);
    return out;
  }

  // ---------- 流年流月 ----------
  const BR = "子丑寅卯辰巳午未申酉戌亥".split("");
  const annualCenter = y => { const s = mod(11 - mod(y, 9), 9); return s === 0 ? 9 : s; };
  const BRANCH_DIR = { 0: 1, 1: 8, 2: 8, 3: 3, 4: 4, 5: 4, 6: 9, 7: 2, 8: 2, 9: 7, 10: 6, 11: 6 };
  function annual(year) {
    const b = mod(year - 4, 12);
    const center = annualCenter(year);
    const g = fly(center, true);
    const find = s => Number(Object.keys(g).find(k => g[k] === s));
    const sha = { 0: 9, 4: 9, 8: 9, 2: 1, 6: 1, 10: 1, 11: 7, 3: 7, 7: 7, 5: 3, 9: 3, 1: 3 }[b]; // 三煞宮
    return {
      year, center, grid: g, branch: BR[b],
      wuhuang: find(5), erhei: find(2), sanbi: find(3), qichi: find(7),
      taisui: { palace: BRANCH_DIR[b], mountain: BR[b] }, suipo: { palace: BRANCH_DIR[(b + 6) % 12], mountain: BR[(b + 6) % 12] },
      sansha: sha,
    };
  }
  function monthlyCenters(year) {
    const b = mod(year - 4, 12);
    const first = [0, 6, 3, 9].includes(b) ? 8 : [4, 10, 1, 7].includes(b) ? 5 : 2; // 子午卯酉八白、辰戌丑未五黃、寅申巳亥二黑
    const names = ["寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥", "子", "丑"];
    const ranges = monthRanges(year);
    return names.map((n, i) => {
      const c = mod(first - 1 - i, 9) + 1, g = fly(c, true);
      const find = s => Number(Object.keys(g).find(k => g[k] === s));
      return { month: n + "月", center: c, grid: g, wuhuang: find(5), erhei: find(2), range: ranges[i] || "" };
    });
  }
  function monthRanges(year) { // 依節氣切換月建（需 IChing.calendar），回傳 12 段 "m/d–m/d"
    const cal = root.IChing && root.IChing.calendar;
    if (!cal) return [];
    const out = [], fmt = d => `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
    let d = new Date(Date.UTC(year, 1, 1)), prev = cal(d.toISOString().slice(0, 10)).monthBranch, start = null;
    for (let k = 0; k < 400 && out.length < 12; k++) {
      const s = d.toISOString().slice(0, 10), mb = cal(s).monthBranch;
      if (mb !== prev) { if (start) { const e = new Date(d); e.setUTCDate(e.getUTCDate() - 1); out.push(`${fmt(start)}–${fmt(e)}`); } if (mb === 2 || start) start = new Date(d); prev = mb; }
      d.setUTCDate(d.getUTCDate() + 1);
    }
    return out;
  }

  // ---------- 八宅 ----------
  const GUA_NAME = { 1: "坎", 2: "坤", 3: "震", 4: "巽", 6: "乾", 7: "兌", 8: "艮", 9: "離" };
  const EAST = [1, 3, 4, 9];
  // 遊年：依序 生氣、天醫、延年、伏位、禍害、六煞、五鬼、絕命 之宮位
  const YOUNIAN_ORDER = ["生氣", "天醫", "延年", "伏位", "禍害", "六煞", "五鬼", "絕命"];
  const YOUNIAN = {
    1: [4, 3, 9, 1, 7, 6, 8, 2], 2: [8, 7, 6, 2, 3, 9, 4, 1], 3: [9, 1, 4, 3, 2, 8, 6, 7], 4: [1, 9, 3, 4, 6, 7, 2, 8],
    6: [7, 8, 2, 6, 4, 1, 3, 9], 7: [6, 2, 8, 7, 1, 4, 9, 3], 8: [2, 6, 7, 8, 9, 3, 1, 4], 9: [3, 4, 1, 9, 8, 2, 7, 6],
  };
  const YOUNIAN_V = { 生氣: 3, 天醫: 2, 延年: 2, 伏位: 1, 禍害: -1, 六煞: -2, 五鬼: -2, 絕命: -3 };
  const YOUNIAN_DESC = { 生氣: "財運、活力、升遷", 天醫: "健康、貴人", 延年: "人緣、感情、穩定", 伏位: "安定、守成", 禍害: "口舌小人", 六煞: "桃花糾紛、失誤", 五鬼: "是非、意外、破財", 絕命: "最凶，健康與重大損失" };
  function mingGua(birthDate, gender) { // birthDate "YYYY-MM-DD"，以立春（約 2/4）為年界
    const [y, m, d] = birthDate.split("-").map(Number);
    const yy = (m < 2 || (m === 2 && d < 4)) ? y - 1 : y;
    let g = gender === "女" ? mod(mod(yy, 9) + 4, 9) : mod(11 - mod(yy, 9), 9);
    if (g === 0) g = 9;
    if (g === 5) g = gender === "女" ? 8 : 2;
    const dirs = {};
    YOUNIAN[g].forEach((pal, i) => { dirs[pal] = YOUNIAN_ORDER[i]; });
    return { gua: g, name: GUA_NAME[g] + "命", group: EAST.includes(g) ? "東四命" : "西四命", year: yy, dirs, younian: YOUNIAN[g] };
  }
  const houseGroup = zuoPalace => EAST.includes(zuoPalace) ? "東四宅" : "西四宅";

  // ---------- 星曜組合斷語 ----------
  const COMBO = {
    "1-4": [true, "文昌星組合，利考試、升遷、企劃與文書"], "1-6": [true, "官貴提升，利升職、得上司賞識"], "1-8": [true, "財星生扶，事業與財運並進"],
    "1-9": [null, "水火交會：旺時名利雙收，衰時易有情緒與眼疾"], "1-7": [null, "金水相生，利口才業務；也主桃花"], "1-2": [false, "土克水，夫妻／合夥不睦，腸胃與腎"],
    "1-3": [null, "水生木，利開創，但口舌稍多"], "1-5": [false, "五黃克水，腎、耳與泌尿；決策易失誤"],
    "2-3": [false, "鬥牛煞：口舌爭執、官非糾紛"], "2-5": [false, "病符遇五黃：疾病、災厄最重，必須化解"], "2-6": [null, "土生金：旺時富貴，衰時長輩健康"],
    "2-7": [null, "先天火：旺時進財，衰時防火災、口舌"], "2-8": [true, "雙土成財，利置產、累積"], "2-9": [null, "火生土：旺時添丁，衰時愚鈍、病符加重"], "2-4": [false, "木克土：婆媳與女性糾紛、腸胃"],
    "3-4": [false, "雙木成林：桃花、出軌、心神不寧"], "3-5": [false, "破財、肝膽疾"], "3-7": [false, "穿心煞：劫盜、受傷、被人中傷"],
    "3-8": [false, "木克土：不利小孩、手腳筋骨"], "3-9": [true, "木火通明：聰明、名聲、才華發揮"], "3-6": [false, "金克木：長輩壓力、頭部與筋骨"],
    "4-5": [false, "五黃遇文曲：乳房、呼吸道；文書出錯"], "4-6": [false, "金克木：頭痛、長輩不合"], "4-7": [false, "金木相戰：桃花糾紛、被騙"],
    "4-8": [null, "文筆遇八白：利文教；也防小人"], "4-9": [true, "木火通明：文昌大利，利考試、創作"],
    "5-6": [false, "頭部疾患、權威受損"], "5-7": [false, "口舌、中毒、飲食出問題"], "5-8": [false, "手、骨、脾胃"], "5-9": [false, "火生五黃：最凶，防火災、重病、官非"],
    "6-7": [false, "交劍煞：爭鬥、盜劫、刀傷"], "6-8": [true, "武曲遇八白：富貴雙全，利權位與財"], "6-9": [false, "火燒天門：長輩不和、頭疾、上司衝突"],
    "7-8": [true, "少男少女：喜慶、人緣、進財"], "7-9": [false, "回祿之災：火災、口舌、血光"], "8-9": [true, "喜慶星：婚嫁、升遷、添丁、名聲"],
  };
  function comboOf(a, b) {
    if (a === b) {
      const t = STAR[a];
      return [a === 5 || a === 2 ? false : null, `雙${t.short}：${t.nature}的力量加倍`];
    }
    return COMBO[Math.min(a, b) + "-" + Math.max(a, b)] || [null, "互動平和"];
  }
  // 通關／化洩建議
  function remedyFor(a, b, cur) {
    const out = [];
    const bad = s => s === 5 || s === 2 || timeliness(s, cur).v < 0;
    if ([a, b].includes(5) || [a, b].includes(2)) out.push({ wx: "金", why: "洩五黃、二黑土煞" });
    const ea = STAR[a].wx, eb = STAR[b].wx;
    if (ea !== eb) {
      const keep = (x, y) => WX_KE[x] === y ? Object.keys(WX_SHENG).find(m => WX_SHENG[x] === m && WX_SHENG[m] === y) : null;
      const t = keep(ea, eb) || keep(eb, ea);
      if (t && !out.some(o => o.wx === t)) out.push({ wx: t, why: `通關（${ea}${WX_KE[ea] === eb ? "克" : "被克於"}${eb}）` });
    }
    if (!out.length && (bad(a) || bad(b)) && [a, b].includes(3)) out.push({ wx: "火", why: "洩三碧木的是非之氣" });
    if (!out.length && (bad(a) || bad(b)) && [a, b].includes(7)) out.push({ wx: "水", why: "洩七赤金的劫盜之氣" });
    return out;
  }

  // ---------- 巒頭檢核 ----------
  const CHECKS = {
    office: [
      { id: "roadHit", g: "外局", t: "大門或窗戶正對馬路、巷道直沖（路沖）", v: -10, fix: "門口設屏風或玄關櫃、擺高大綠植擋直沖；窗戶加百葉或紗簾。" },
      { id: "arcRoad", g: "外局", t: "窗外或門外是反弓路、高架橋彎外側", v: -7, fix: "常拉紗簾、窗台擺圓葉植物緩衝；重要座位避開該面。" },
      { id: "sharpOut", g: "外局", t: "窗外有尖角、屋角、招牌角直射（尖角煞、壁刀）", v: -6, fix: "百葉窗遮擋；窗台放圓形擺件或闊葉植物化解。" },
      { id: "tianzhan", g: "外局", t: "正對兩棟大樓之間的窄縫（天斬煞）", v: -8, fix: "該方向長期遮簾，座位不要正對；可放厚重擺件穩氣。" },
      { id: "openFront", g: "外局", t: "大樓／辦公室前方開闊（明堂寬）", v: 6, fix: "保持門前整潔通暢，不堆雜物，讓明堂聚氣。" },
      { id: "backSupport", g: "外局", t: "大樓後方有更高建物或山（後有靠山）", v: 6, fix: "維持現狀；主管座位宜背靠此方向。" },
      { id: "passThrough", g: "室內", t: "大門一進來直通窗戶或後門（穿堂煞）", v: -8, fix: "在門與窗之間設屏風、櫃體或隔間，讓氣流迴旋。" },
      { id: "doorToilet", g: "室內", t: "大門正對廁所、電梯或樓梯", v: -6, fix: "廁所門常關並掛門簾；入口設玄關屏風。" },
      { id: "backDoor", g: "座位", t: "座位背後是門、走道或窗（背後無靠）", v: -8, fix: "換到背後是實牆的位置；不能換就用高背椅或背後放矮櫃、屏風。" },
      { id: "faceDoor", g: "座位", t: "座位正對門口（門沖）", v: -6, fix: "桌子轉向斜對門口（看得到門但不正對），或桌前放隔板／植物。" },
      { id: "beam", g: "座位", t: "座位上方有橫樑壓頂（樑壓）", v: -6, fix: "移開座位；無法移動時做天花板包樑，或在樑下掛葫蘆。" },
      { id: "corner", g: "座位", t: "座位被柱角、櫃角直對（壁刀）", v: -4, fix: "角上放植物或掛布簾柔化，或桌子轉向避開。" },
      { id: "nearToilet", g: "座位", t: "座位緊鄰或背靠廁所、茶水間", v: -5, fix: "換位；或保持廁所乾燥通風、門常關，牆邊放除濕與淨化植物。" },
      { id: "bossPos", g: "座位", t: "主管座位位於辦公室內側、看得到門的「權位」", v: 6, fix: "維持；桌面保持整潔、背後實牆。" },
      { id: "bossNearDoor", g: "座位", t: "主管座位靠近入口或在走道旁", v: -5, fix: "主管應移到內側斜對角、背後有實牆的位置。" },
      { id: "acHit", g: "座位", t: "冷氣出風口直吹座位", v: -3, fix: "調整出風口角度或加導風板。" },
      { id: "mirror", g: "室內", t: "大面鏡子或反光玻璃正對大門或座位", v: -4, fix: "移開或加簾遮蓋，鏡子不對門、不對座位。" },
      { id: "dark", g: "室內", t: "光線昏暗或角落長期陰暗", v: -4, fix: "補足照明，暗角放常亮燈；陰暗處不放重要座位。" },
      { id: "clutter", g: "室內", t: "雜物堆積、走道阻塞、檔案凌亂", v: -5, fix: "定期清理；走道淨空讓氣流通暢，財位尤其保持乾淨。" },
      { id: "deadPlant", g: "室內", t: "有枯萎植物、乾燥花或假花灰塵多", v: -3, fix: "移除枯萎植物，換成健康常綠植物。" },
      { id: "plants", g: "室內", t: "有健康綠植、整體明亮通風整潔", v: 4, fix: "維持；植物放在生氣方或旺向星方更佳。" },
    ],
  };
  CHECKS.home = CHECKS.office.filter(c => !["bossPos", "bossNearDoor"].includes(c.id)).concat([
    { id: "bedBeam", g: "臥室", t: "床頭上方有橫樑或床頭靠窗", v: -6, fix: "移床到實牆、無樑位置；床頭用厚實床板。" },
    { id: "bedMirror", g: "臥室", t: "鏡子正對床", v: -4, fix: "移開或加蓋布。" },
    { id: "stoveSink", g: "廚房", t: "爐灶與水槽緊貼或正對（水火相沖）", v: -4, fix: "之間放木質砧板或綠色物品通關，或增加距離。" },
    { id: "stoveDoor", g: "廚房", t: "爐灶正對大門或廁所門", v: -5, fix: "加門簾或屏風阻隔。" },
  ]);

  const USAGES = {
    office: ["大門", "主管室", "員工座位", "會議室", "財務／收銀", "接待／櫃台", "業務部", "研發／企劃", "茶水間", "廁所", "倉庫／雜物", "機房／電器", "窗戶採光", "走道", "空置"],
    home: ["大門", "客廳", "主臥", "小孩房", "書房", "長輩房", "廚房", "爐灶", "廁所", "神明廳", "儲藏室", "陽台／窗", "走道", "空置"],
  };
  // 用途需求：x=重向星（財、動）、s=重山星（人、靜）、low=宜放在衰煞位（壓煞）
  const USE_NEED = {
    大門: "x", "接待／櫃台": "x", "財務／收銀": "x", 業務部: "x", 會議室: "x", 客廳: "x", "陽台／窗": "x", 窗戶採光: "x", 走道: "x",
    主管室: "s", 員工座位: "s", "研發／企劃": "s", 主臥: "s", 小孩房: "s", 書房: "s", 長輩房: "s", 神明廳: "s",
    廁所: "low", "倉庫／雜物": "low", 儲藏室: "low", 茶水間: "low", "機房／電器": "low", 廚房: "low", 爐灶: "low",
  };

  // ---------- 綜合分析 ----------
  function analyze(input) {
    // input: {kind, facing, buildYear, year, person:{birth, gender}|null, sectors:{1..9:[usage]}, checks:[id], mode}
    const year = input.year, cur = periodOf(year);
    const period = input.period || periodOf(input.buildYear);
    const chart = flyingChart(input.facing, period, { mode: input.mode });
    const an = annual(year);
    const person = input.person && input.person.birth ? mingGua(input.person.birth, input.person.gender) : null;
    const kind = input.kind === "home" ? "home" : "office";

    // 宮位評估
    const palaces = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => {
      const s = chart.shan[k], x = chart.xi[k], y = chart.yun[k], a = an.grid[k];
      const ts = timeliness(s, cur), tx = timeliness(x, cur);
      const [cg, ctext] = comboOf(s, x);
      const usages = (input.sectors && input.sectors[k]) || [];
      let score = tx.v * 1.2 + ts.v * 0.8 + (cg === true ? 1 : cg === false ? -1.2 : 0);
      const why = [{ v: Math.round(tx.v * 12) / 10, t: `向星${x}（${tx.label}）` }, { v: Math.round(ts.v * 8) / 10, t: `山星${s}（${ts.label}）` }];
      if (cg !== null) why.push({ v: cg ? 1 : -1.2, t: `山向${s}${x}組合` });
      const aT = a === 5 ? -1.5 : a === 2 ? -1 : a === 3 ? -0.6 : a === 7 ? -0.4 : [cur, mod(cur, 9) + 1, 8, 9, 1, 6].includes(a) ? 0.4 : 0;
      if (aT) { score += aT; why.push({ v: aT, t: `流年${STAR[a].short}到宮` }); }
      if (k === an.taisui.palace) { score -= 0.5; why.push({ v: -0.5, t: `太歲（${an.taisui.mountain}）` }); }
      if (k === an.suipo.palace) { score -= 0.8; why.push({ v: -0.8, t: `歲破（${an.suipo.mountain}）` }); }
      if (k === an.sansha) { score -= 0.5; why.push({ v: -0.5, t: "三煞方" }); }
      // 用途配星
      const useNotes = [];
      usages.forEach(u => {
        const need = USE_NEED[u];
        if (need === "x") {
          if (tx.v >= 1) { score += 0.8; useNotes.push({ ok: true, t: `${u}在向星${x}（${tx.label}）位，納旺氣，很好。` }); }
          else if (x === 5 || x === 2) { score -= 1; useNotes.push({ ok: false, t: `${u}落在向星${x}（${STAR[x].short}）位，動則引煞，需重點化解或改動線。` }); }
          else useNotes.push({ ok: null, t: `${u}所在向星${x}${tx.label}，效果普通。` });
        } else if (need === "s") {
          if (ts.v >= 1) { score += 0.6; useNotes.push({ ok: true, t: `${u}在山星${s}（${ts.label}）位，利人丁健康與穩定。` }); }
          else if (s === 5 || s === 2) { score -= 0.8; useNotes.push({ ok: false, t: `${u}落在山星${s}（${STAR[s].short}）位，久坐易影響健康，建議化解或換位。` }); }
          else useNotes.push({ ok: null, t: `${u}所在山星${s}${ts.label}，宜搭配化解。` });
        } else if (need === "low") {
          if (s === 5 || x === 5 || (s === 2 && x === 2)) { score += 0.5; useNotes.push({ ok: true, t: `${u}放在五黃／二黑煞位，正好「以穢壓煞」，配置合理。` }); }
          else if (tx.v >= 1.5 || ts.v >= 1.5) { score -= 0.8; useNotes.push({ ok: false, t: `${u}占用了旺氣位（向星${x}${tx.label}、山星${s}${ts.label}），浪費好位置；可考慮與其他區域對調。` }); }
          else useNotes.push({ ok: true, t: `${u}放在衰氣位，配置合理。` });
        }
      });
      const remedies = remedyFor(s, x, cur);
      if (a === 5 || a === 2) { if (!remedies.some(r => r.wx === "金")) remedies.push({ wx: "金", why: `化流年${STAR[a].short}` }); }
      const yn = person ? person.dirs[k] : null;
      return {
        k, info: PALACE_INFO[k], s, x, y, a, ts, tx, combo: { good: cg, text: ctext }, usages, useNotes, remedies, younian: yn,
        score: Math.round(score * 10) / 10, why,
        index: Math.max(5, Math.min(95, Math.round(50 + 9 * score))),
      };
    });

    // 座位建議：命卦遊年＋山星＋流年
    let seats = [];
    if (person) {
      seats = palaces.filter(p => p.k !== 5).map(p => {
        const yv = YOUNIAN_V[p.younian] || 0;
        const v = yv * 1.2 + p.ts.v + p.tx.v * 0.4 + (p.a === 5 ? -2 : p.a === 2 ? -1.2 : 0) + (p.usages.some(u => ["廁所", "茶水間", "倉庫／雜物", "儲藏室", "廚房"].includes(u)) ? -3 : 0);
        return { k: p.k, dir: p.info.dir, younian: p.younian, v: Math.round(v * 10) / 10, p };
      }).sort((a, b) => b.v - a.v);
    }
    const faceDirs = person ? ["生氣", "延年", "天醫"].map(n => ({ n, dir: PALACE_INFO[person.younian[YOUNIAN_ORDER.indexOf(n)]].dir })) : [];

    // 巒頭
    const list = CHECKS[kind];
    const checked = list.filter(c => (input.checks || []).includes(c.id));
    const luanScore = checked.reduce((a, c) => a + c.v, 0);

    // 綜合指數
    const comp = [];
    const C = (t, v) => comp.push({ t, v });
    chart.patterns.forEach(p => C(`格局：${p.name}`, p.score));
    const xHead = timeliness(chart.xi[chart.xiang.palace], cur), sHead = timeliness(chart.shan[chart.zuo.palace], cur);
    C(`向首向星${chart.xi[chart.xiang.palace]}（${xHead.label}）`, xHead.v * 4);
    C(`坐山山星${chart.shan[chart.zuo.palace]}（${sHead.label}）`, sHead.v * 3);
    if (period !== cur) C(`宅運為${period}運，現行${cur}運（失運）`, period === cur - 1 || (cur === 1 && period === 9) ? -2 : -4);
    if (person) C(`宅命相配：${houseGroup(chart.zuo.palace)}・${person.group}`, houseGroup(chart.zuo.palace).slice(0, 2) === person.group.slice(0, 2) ? 5 : -4);
    if (chart.warnings.some(w => w.includes("空亡"))) C("向度落空亡", -8);
    if (luanScore) C(`巒頭（勾選 ${checked.length} 項）`, luanScore);
    const useV = palaces.reduce((a, p) => a + p.useNotes.reduce((b, n) => b + (n.ok === true ? 1 : n.ok === false ? -1.5 : 0), 0), 0);
    if (useV) C("宮位用途配置", Math.round(useV * 10) / 10);
    const total = Math.max(5, Math.min(98, Math.round(62 + comp.reduce((a, c) => a + c.v, 0))));
    const grade = total >= 85 ? "上吉" : total >= 72 ? "吉" : total >= 60 ? "中平偏吉" : total >= 48 ? "中平" : total >= 35 ? "偏凶，需調整" : "凶，宜大幅改善";

    // 重點待辦（依嚴重度排序）
    const todo = [];
    chart.warnings.filter(w => w.includes("空亡")).forEach(w => todo.push({ lv: 3, t: w }));
    palaces.filter(p => p.k !== 5 && (p.a === 5 || (p.x === 5 && p.a === 2) || p.combo.text.startsWith("病符遇五黃"))).forEach(p => {
      const where = `${p.info.dir}方${p.usages.length ? `（${p.usages.join("、")}）` : ""}`;
      const t = p.a === 5
        ? `${where}：今年五黃煞到，避免施工、別放紅色物品；放銅葫蘆或六帝錢化解。`
        : `${where}：這區長期有「病符＋五黃」，不宜久坐或當財務區；放銅葫蘆、六帝錢等金屬擺件化解。`;
      todo.push({ lv: p.a === 5 ? (p.usages.length ? 3.3 : 3.2) : 3, t });
    });
    palaces.filter(p => p.k !== 5 && p.a === 2).forEach(p => todo.push({ lv: 2, t: `${p.info.dir}方：今年二黑病符到，坐這裡的人注意健康；放金屬擺件、保持安靜。` }));
    palaces.forEach(p => p.useNotes.filter(n => n.ok === false).forEach(n => todo.push({ lv: 2, t: `${p.info.dir}：${n.t}` })));
    checked.filter(c => c.v < 0).sort((a, b) => a.v - b.v).forEach(c => todo.push({ lv: c.v <= -7 ? 3 : 2, t: `${c.t} → ${c.fix}` }));
    const wangX = palaces.filter(p => p.k !== 5 && p.tx.v >= 1.5).map(p => p.info.dir);
    if (wangX.length) todo.push({ lv: 1, t: `旺財方（向星當旺／生氣）在${wangX.join("、")}：宜保持明亮、通暢、多活動，可設入口、接待、業務或放流動水景。` });
    const wangS = palaces.filter(p => p.k !== 5 && p.ts.v >= 1.5).map(p => p.info.dir);
    if (wangS.length) todo.push({ lv: 1, t: `旺丁方（山星當旺／生氣）在${wangS.join("、")}：宜安靜、有實牆或高櫃，適合主管與核心人員座位。` });
    const wenchang = palaces.filter(p => p.k !== 5 && (p.s === 4 || p.x === 4 || p.a === 4 || p.combo.text.startsWith("文昌"))).map(p => p.info.dir);
    if (wenchang.length) todo.push({ lv: 1, t: `文昌位（四綠到宮）在${[...new Set(wenchang)].join("、")}：適合企劃、研發、考證照的人，可放四支富貴竹（水培）。` });
    todo.sort((a, b) => b.lv - a.lv);
    todo.forEach(t => { t.lv = Math.floor(t.lv); });

    const headline = `${chart.label}・${period}運宅（${grade}，${total} 分）`;
    return { input, year, cur, period, chart, annual: an, person, palaces, seats, faceDirs, checked, luanScore, comp, total, grade, todo, headline, kind };
  }

  root.Fengshui = {
    MOUNTAINS, PALACE_INFO, STAR, WX_COLOR, WX_ITEM, CHECKS, USAGES, YOUNIAN_DESC, YUAN,
    mountainAt, periodOf, PERIOD_RANGE, flyingChart, annual, monthlyCenters, mingGua, houseGroup, comboOf, timeliness, analyze,
  };
})(typeof window !== "undefined" ? window : globalThis);
