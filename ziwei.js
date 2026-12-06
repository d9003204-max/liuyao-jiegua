// 紫微斗數排盤引擎：天文法農曆換算（定朔、定氣）＋安星。純函式，無外部依賴。
// 時區以 UTC+8（台灣）為準。
(function (root) {
  const STEMS = "甲乙丙丁戊己庚辛壬癸".split("");
  const BRANCHES = "子丑寅卯辰巳午未申酉戌亥".split("");
  const ZODIAC = "鼠牛虎兔龍蛇馬羊猴雞狗豬".split("");
  const HOURS = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"].map((b, i) =>
    ({ idx: i, name: b + "時", range: i === 0 ? "23:00–00:59" : `${String(i * 2 - 1).padStart(2, "0")}:00–${String(i * 2).padStart(2, "0")}:59` }));
  const rad = Math.PI / 180;
  const mod = (a, n) => ((a % n) + n) % n;

  // ---------- 天文計算 ----------
  function jdFromDate(y, m, d) { // 公曆日期 0 時（UT）的儒略日
    if (m <= 2) { y -= 1; m += 12; }
    const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
  }
  function dateFromDayNo(n) { // 日序（UTC+8 的民用日，JD 整數）→ {y,m,d}
    const Z = n, alpha = Math.floor((Z - 1867216.25) / 36524.25);
    const A = Z + 1 + alpha - Math.floor(alpha / 4), B = A + 1524;
    const C = Math.floor((B - 122.1) / 365.25), D = Math.floor(365.25 * C), E = Math.floor((B - D) / 30.6001);
    const d = B - D - Math.floor(30.6001 * E), m = E < 14 ? E - 1 : E - 13, y = m > 2 ? C - 4716 : C - 4715;
    return { y, m, d };
  }
  const dayNo = (y, m, d) => Math.round(jdFromDate(y, m, d) + 0.5); // 該日的整數日序
  const localDayOf = jdUT => Math.floor(jdUT + 0.5 + 8 / 24); // UT 時刻落在台灣哪一天
  function deltaT(y) { // 秒，粗略即可（誤差影響僅數十秒）
    if (y < 1950) return 29;
    if (y < 2000) return 29 + (y - 1950) * 0.7;
    return 64 + (y - 2000) * 0.35;
  }
  // 太陽視黃經（Meeus 第 25 章低精度，約 0.01°）
  function sunLongitude(jde) {
    const T = (jde - 2451545.0) / 36525;
    const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
    const M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) * rad;
    const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M) + (0.019993 - 0.000101 * T) * Math.sin(2 * M) + 0.000289 * Math.sin(3 * M);
    const om = (125.04 - 1934.136 * T) * rad;
    return mod(L0 + C - 0.00569 - 0.00478 * Math.sin(om), 360);
  }
  // 太陽到達指定黃經的時刻（JDE），由估計值迭代
  function solarTermJDE(year, deg) {
    let jde = jdFromDate(year, 3, 20) + mod(deg, 360) / 360 * 365.2422;
    for (let i = 0; i < 50; i++) {
      const diff = mod(deg - sunLongitude(jde) + 180, 360) - 180;
      jde += diff / 360 * 365.2422;
      if (Math.abs(diff) < 1e-6) break;
    }
    return jde;
  }
  // 朔（Meeus 第 49 章），k 為整數
  function newMoonJDE(k) {
    const T = k / 1236.85, T2 = T * T, T3 = T2 * T, T4 = T3 * T;
    let jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T2 - 0.00000015 * T3 + 0.00000000073 * T4;
    const E = 1 - 0.002516 * T - 0.0000074 * T2;
    const M = (2.5534 + 29.1053567 * k - 0.0000014 * T2 - 0.00000011 * T3) * rad;
    const Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T2 + 0.00001238 * T3 - 0.000000058 * T4) * rad;
    const F = (160.7108 + 390.67050284 * k - 0.0016118 * T2 - 0.00000227 * T3 + 0.000000011 * T4) * rad;
    const Om = (124.7746 - 1.56375588 * k + 0.0020672 * T2 + 0.00000215 * T3) * rad;
    const s = Math.sin;
    jde += -0.4072 * s(Mp) + 0.17241 * E * s(M) + 0.01608 * s(2 * Mp) + 0.01039 * s(2 * F)
      + 0.00739 * E * s(Mp - M) - 0.00514 * E * s(Mp + M) + 0.00208 * E * E * s(2 * M)
      - 0.00111 * s(Mp - 2 * F) - 0.00057 * s(Mp + 2 * F) + 0.00056 * E * s(2 * Mp + M)
      - 0.00042 * s(3 * Mp) + 0.00042 * E * s(M + 2 * F) + 0.00038 * E * s(M - 2 * F)
      - 0.00024 * E * s(2 * Mp - M) - 0.00017 * s(Om) - 0.00007 * s(Mp + 2 * M)
      + 0.00004 * s(2 * Mp - 2 * F) + 0.00004 * s(3 * M) + 0.00003 * s(Mp + M - 2 * F)
      + 0.00003 * s(2 * Mp + 2 * F) - 0.00003 * s(Mp + M + 2 * F) + 0.00003 * s(Mp - M + 2 * F)
      - 0.00002 * s(Mp - M - 2 * F) - 0.00002 * s(3 * Mp + M) + 0.00002 * s(4 * Mp);
    // 主要行星攝動項
    const A = [299.77 + 0.107408 * k - 0.009173 * T2, 251.88 + 0.016321 * k, 251.83 + 26.651886 * k, 349.42 + 36.412478 * k,
      84.66 + 18.206239 * k, 141.74 + 53.303771 * k, 207.14 + 2.453732 * k, 154.84 + 7.30686 * k, 34.52 + 27.261239 * k,
      207.19 + 0.121824 * k, 291.34 + 1.844379 * k, 161.72 + 24.198154 * k, 239.56 + 25.513099 * k, 331.55 + 3.592518 * k];
    const W = [0.000325, 0.000165, 0.000164, 0.000126, 0.00011, 0.000062, 0.00006, 0.000056, 0.000047, 0.000042, 0.00004, 0.000037, 0.000035, 0.000023];
    A.forEach((a, i) => { jde += W[i] * s(a * rad); });
    return jde;
  }
  const toUT = (jde, y) => jde - deltaT(y) / 86400;
  const newMoonDay = k => { const j = newMoonJDE(k); return localDayOf(toUT(j, 2000 + k / 12.37)); };
  const termDay = (year, deg) => localDayOf(toUT(solarTermJDE(year, deg), year));

  // 冬至 (Y-1) 到 冬至 (Y) 之間的農曆月份；第一個月為十一月（含冬至）
  const segCache = {};
  function segment(Y) {
    if (segCache[Y]) return segCache[Y];
    const ws0 = termDay(Y - 1, 270), ws1 = termDay(Y, 270);
    let k = Math.floor((jdFromDate(Y - 1, 12, 21) - 2451550.09766) / 29.530588861) + 1;
    while (newMoonDay(k) > ws0) k--;
    while (newMoonDay(k + 1) <= ws0) k++;
    const starts = [];
    for (let i = 0; i < 15; i++) starts.push(newMoonDay(k + i));
    let last = 0; // 含冬至(Y) 的月份索引
    while (starts[last + 1] <= ws1) last++;
    const leapYear = last === 13;
    // 中氣日：大寒 300°… 依序；檢查每月是否含中氣
    const zq = [];
    for (let d = 270; d <= 270 + 390; d += 30) { const deg = d % 360, yy = d < 360 ? Y - 1 : Y; zq.push(termDay(yy, deg)); }
    const hasZq = i => zq.some(t => t >= starts[i] && t < starts[i + 1]);
    const months = [];
    let num = 11, leapUsed = false;
    for (let i = 0; i <= last; i++) {
      let leap = false;
      if (i > 0) {
        if (leapYear && !leapUsed && !hasZq(i)) { leap = true; leapUsed = true; }
        else num = num % 12 + 1;
      }
      months.push({ start: starts[i], end: starts[i + 1], num, leap });
    }
    return (segCache[Y] = months);
  }

  // 公曆 → 農曆
  function solarToLunar(y, m, d) {
    const n = dayNo(y, m, d);
    for (const Y of [y, y + 1]) {
      const seg = segment(Y);
      const mo = seg.find(x => n >= x.start && n < x.end);
      if (mo) {
        // 十一、十二月（正月之前）屬上一年
        const idx = seg.indexOf(mo);
        const firstJan = seg.findIndex(x => x.num === 1 && !x.leap);
        const lunarYear = firstJan >= 0 && idx >= firstJan ? Y : Y - 1;
        return { year: lunarYear, month: mo.num, leap: mo.leap, day: n - mo.start + 1, monthDays: mo.end - mo.start };
      }
    }
    throw new Error("日期超出範圍");
  }
  // 農曆 → 公曆
  function lunarToSolar(year, month, day, leap) {
    for (const Y of [year, year + 1]) {
      const seg = segment(Y);
      const firstJan = seg.findIndex(x => x.num === 1 && !x.leap);
      const cand = seg.filter((x, i) => x.num === month && !!x.leap === !!leap && ((i >= firstJan ? Y : Y - 1) === year));
      if (cand.length) {
        const mo = cand[0];
        if (day > mo.end - mo.start) throw new Error(`該月只有 ${mo.end - mo.start} 天`);
        return dateFromDayNo(mo.start + day - 1);
      }
    }
    throw new Error(leap ? `${year} 年沒有閏${month}月` : "找不到該農曆日期");
  }

  // ---------- 時間校正 ----------
  function equationOfTime(y, m, d) { // 分鐘（近似）
    const N = dayNo(y, m, d) - dayNo(y, 1, 1) + 1, B = (360 * (N - 81) / 364) * rad;
    return 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  }
  // 依鐘錶時間求時辰；回傳校正後時間、時辰、日期是否需加一天（23 點後換日）
  function resolveHour({ y, m, d, time, dst, longitude, lateZiNextDay = true }) {
    let [hh, mi] = time.split(":").map(Number);
    let mins = hh * 60 + mi;
    const notes = [];
    if (dst) { mins -= 60; notes.push("扣除夏令時間 60 分"); }
    if (longitude != null && !isNaN(longitude)) {
      const lc = (longitude - 120) * 4, eot = equationOfTime(y, m, d);
      mins += lc + eot;
      notes.push(`真太陽時：經度 ${lc >= 0 ? "+" : ""}${lc.toFixed(1)} 分、均時差 ${eot >= 0 ? "+" : ""}${eot.toFixed(1)} 分`);
    }
    let dayShift = 0;
    if (mins < 0) { mins += 1440; dayShift = -1; }
    if (mins >= 1440) { mins -= 1440; dayShift = 1; }
    const h = Math.floor(mins / 60), hourIdx = Math.floor((h + 1) / 2) % 12;
    if (h === 23 && lateZiNextDay) { dayShift += 1; notes.push("23 點後為子時，日期以隔日計"); }
    const t = `${String(h).padStart(2, "0")}:${String(Math.floor(mins % 60)).padStart(2, "0")}`;
    return { hourIdx, dayShift, corrected: t, notes };
  }
  function addDays(y, m, d, k) { return dateFromDayNo(dayNo(y, m, d) + k); }

  // ---------- 安星 ----------
  const PALACE_NAMES = ["命宮", "兄弟", "夫妻", "子女", "財帛", "疾厄", "遷移", "交友", "官祿", "田宅", "福德", "父母"];
  const NAYIN_WX = "金火木土金火水土金木水土火木水金火木土金火水土金木水土火木水";
  const JU = { 水: 2, 木: 3, 金: 4, 土: 5, 火: 6 };
  const JU_NAME = { 2: "水二局", 3: "木三局", 4: "金四局", 5: "土五局", 6: "火六局" };
  const gzIndex = (s, b) => mod(6 * s - 5 * b, 60);
  const SIHUA = { // 祿、權、科、忌
    甲: ["廉貞", "破軍", "武曲", "太陽"], 乙: ["天機", "天梁", "紫微", "太陰"], 丙: ["天同", "天機", "文昌", "廉貞"],
    丁: ["太陰", "天同", "天機", "巨門"], 戊: ["貪狼", "太陰", "右弼", "天機"], 己: ["武曲", "貪狼", "天梁", "文曲"],
    庚: ["太陽", "武曲", "太陰", "天同"], 辛: ["巨門", "太陽", "文曲", "文昌"], 壬: ["天梁", "紫微", "左輔", "武曲"],
    癸: ["破軍", "巨門", "太陰", "貪狼"],
  };
  const HUA = ["祿", "權", "科", "忌"];
  const MING_ZHU = ["貪狼", "巨門", "祿存", "文曲", "廉貞", "武曲", "破軍", "武曲", "廉貞", "文曲", "祿存", "巨門"];
  const SHEN_ZHU = ["火星", "天相", "天梁", "天同", "文昌", "天機", "火星", "天相", "天梁", "天同", "文昌", "天機"];
  const CS12 = ["長生", "沐浴", "冠帶", "臨官", "帝旺", "衰", "病", "死", "墓", "絕", "胎", "養"];
  const LUCKY = ["左輔", "右弼", "文昌", "文曲", "天魁", "天鉞"];
  const SHA = ["擎羊", "陀羅", "火星", "鈴星", "地空", "地劫"];

  function chart(input) {
    // input: {gender:"男"|"女", calendar:"solar"|"lunar", date:"YYYY-MM-DD"（公曆）或 lunar:{year,month,day,leap}, time:"HH:MM" 或 hourIdx, dst, longitude, lateZiNextDay}
    let solar, lunar, hourIdx, timeInfo = { notes: [] };
    if (input.calendar === "lunar") {
      const L = input.lunar;
      solar = lunarToSolar(L.year, L.month, L.day, L.leap);
    } else {
      const [y, m, d] = input.date.split("-").map(Number);
      solar = { y, m, d };
    }
    if (input.time) {
      timeInfo = resolveHour({ ...solar, time: input.time, dst: input.dst, longitude: input.longitude, lateZiNextDay: input.lateZiNextDay !== false });
      hourIdx = timeInfo.hourIdx;
      if (input.calendar !== "lunar" || timeInfo.dayShift) solar = addDays(solar.y, solar.m, solar.d, timeInfo.dayShift);
    } else {
      hourIdx = input.hourIdx;
      if (hourIdx === 12) { hourIdx = 0; if (input.lateZiNextDay !== false) { solar = addDays(solar.y, solar.m, solar.d, 1); timeInfo.notes.push("晚子時，日期以隔日計"); } }
    }
    lunar = solarToLunar(solar.y, solar.m, solar.d);

    // 閏月：十五日以前作本月，十六日起作下個月
    let mNum = lunar.month;
    if (lunar.leap && lunar.day > 15) mNum = mNum % 12 + 1;
    const yStem = mod(lunar.year - 4, 10), yBranch = mod(lunar.year - 4, 12);
    const h = hourIdx, d = lunar.day, m = mNum;

    const ming = mod(2 + (m - 1) - h, 12);
    const shen = mod(2 + (m - 1) + h, 12);
    const stemOf = b => mod((yStem % 5) * 2 + 2 + mod(b - 2, 12), 10);
    const mingStem = stemOf(ming);
    const ny = NAYIN_WX[Math.floor(gzIndex(mingStem, ming) / 2)];
    const ju = JU[ny];

    // 紫微
    let n = 0; while ((d + n) % ju) n++;
    const q = (d + n) / ju;
    const zw = mod(2 + q - 1 + (n % 2 ? -n : n), 12);
    const tf = mod(4 - zw, 12);
    const pos = {};
    const put = (name, b, type) => { (pos[mod(b, 12)] = pos[mod(b, 12)] || []).push({ name, type }); };
    [["紫微", 0], ["天機", -1], ["太陽", -3], ["武曲", -4], ["天同", -5], ["廉貞", -8]].forEach(([s, o]) => put(s, zw + o, "major"));
    [["天府", 0], ["太陰", 1], ["貪狼", 2], ["巨門", 3], ["天相", 4], ["天梁", 5], ["七殺", 6], ["破軍", 10]].forEach(([s, o]) => put(s, tf + o, "major"));

    // 六吉
    const zuo = 4 + (m - 1), you = 10 - (m - 1), chang = 10 - h, qu = 4 + h;
    put("左輔", zuo, "lucky"); put("右弼", you, "lucky"); put("文昌", chang, "lucky"); put("文曲", qu, "lucky");
    const KUI = [[1, 7], [0, 8], [11, 9], [11, 9], [1, 7], [0, 8], [1, 7], [6, 2], [3, 5], [3, 5]][yStem];
    put("天魁", KUI[0], "lucky"); put("天鉞", KUI[1], "lucky");
    // 祿存、羊陀
    const LU = [2, 3, 5, 6, 5, 6, 8, 9, 11, 0][yStem];
    put("祿存", LU, "lu"); put("擎羊", LU + 1, "sha"); put("陀羅", LU - 1, "sha");
    // 火鈴
    const grp = yBranch % 4; // 0 申子辰、1 巳酉丑、2 寅午戌、3 亥卯未
    const FL = { 0: [2, 10], 1: [3, 10], 2: [1, 3], 3: [9, 10] }[grp];
    put("火星", FL[0] + h, "sha"); put("鈴星", FL[1] + h, "sha");
    put("地劫", 11 + h, "sha"); put("地空", 11 - h, "sha");
    // 天馬（年支）
    put("天馬", { 0: 2, 1: 11, 2: 8, 3: 5 }[grp], "minor");
    // 雜曜
    const hl = 3 - yBranch;
    put("紅鸞", hl, "minor"); put("天喜", hl + 6, "minor");
    put("天刑", 9 + (m - 1), "minor"); put("天姚", 1 + (m - 1), "minor");
    put("天哭", 6 - yBranch, "minor"); put("天虛", 6 + yBranch, "minor");
    put("龍池", 4 + yBranch, "minor"); put("鳳閣", 10 - yBranch, "minor");
    const gu = [[2, 10], [5, 1], [8, 4], [11, 7]][Math.floor(mod(yBranch + 1, 12) / 3)];
    put("孤辰", gu[0], "minor"); put("寡宿", gu[1], "minor");
    put("台輔", 6 + h, "minor"); put("封誥", 2 + h, "minor");
    put("三台", zuo + (d - 1), "minor"); put("八座", you - (d - 1), "minor");
    put("恩光", chang + d - 2, "minor"); put("天貴", qu + d - 2, "minor");

    // 四化
    const sh = SIHUA[STEMS[yStem]];
    Object.values(pos).forEach(list => list.forEach(s => { const i = sh.indexOf(s.name); if (i >= 0) s.hua = HUA[i]; }));

    // 大限
    const yang = yStem % 2 === 0;
    const forward = (yang && input.gender === "男") || (!yang && input.gender === "女");
    const palaces = [];
    for (let i = 0; i < 12; i++) {
      const b = mod(ming - i, 12);
      palaces.push({ name: PALACE_NAMES[i], branch: b, stem: stemOf(b), gz: STEMS[stemOf(b)] + BRANCHES[b] });
    }
    palaces.forEach(p => {
      const k = forward ? mod(p.branch - ming, 12) : mod(ming - p.branch, 12);
      p.decade = [ju + 10 * k, ju + 10 * k + 9];
      const stars = pos[p.branch] || [];
      p.major = stars.filter(s => s.type === "major");
      p.lucky = stars.filter(s => s.type === "lucky" || s.type === "lu");
      p.sha = stars.filter(s => s.type === "sha");
      p.minor = stars.filter(s => s.type === "minor");
      p.isShen = p.branch === shen;
    });
    // 長生十二神
    const csStart = { 2: 8, 5: 8, 3: 11, 4: 5, 6: 2 }[ju];
    palaces.forEach(p => { const k = forward ? mod(p.branch - csStart, 12) : mod(csStart - p.branch, 12); p.cs = CS12[k]; });

    const byBranch = b => palaces.find(p => p.branch === mod(b, 12));
    palaces.forEach(p => { p.sanfang = [byBranch(p.branch + 6), byBranch(p.branch + 4), byBranch(p.branch - 4)].map(x => x.name); });
    palaces.forEach(p => p.major.forEach(x => { x.bright = brightOf(x.name, p.branch); }));
    // 宮干飛化：每宮宮干的四化飛入哪一宮；飛回本宮為自化
    palaces.forEach(p => {
      p.fly = SIHUA[STEMS[p.stem]].map((star, i) => {
        const to = palaces.find(q => [...q.major, ...q.lucky].some(x => x.name === star));
        return { hua: HUA[i], star, to: to ? to.name : null, toBranch: to ? to.branch : null };
      });
      p.selfHua = p.fly.filter(f => f.toBranch === p.branch);
    });
    scorePalaces(palaces, byBranch);

    return {
      input, solar, lunar, hourIdx, hourName: HOURS[hourIdx].name, timeInfo, monthUsed: m,
      yearGz: STEMS[yStem] + BRANCHES[yBranch], yStem, yBranch, zodiac: ZODIAC[yBranch], yinyang: (yang ? "陽" : "陰") + input.gender,
      forward, ju, juName: JU_NAME[ju], nayin: ny, mingBranch: ming, shenBranch: shen,
      mingZhu: MING_ZHU[ming], shenZhu: SHEN_ZHU[yBranch], sihua: sh, palaces, byBranch,
      lunarText: `${lunar.year}年（${STEMS[yStem]}${BRANCHES[yBranch]}）${lunar.leap ? "閏" : ""}${lunar.month}月${lunar.day}日`,
    };
  }

  // 簡易吉煞指數：本宮全計、對宮 0.6、三合宮各 0.4；換算 5～95
  // 十四主星亮度（通行表，自寅宮起依序至丑宮；各派略有差異）
  const BRIGHT = {
    紫微: "旺旺得旺廟廟旺旺得旺平廟", 天機: "得旺利平廟陷得旺利平廟陷", 太陽: "旺廟旺旺旺得得陷不陷陷不",
    武曲: "得利廟平旺廟得利廟平旺廟", 天同: "利平平廟陷不旺平平廟旺不", 廉貞: "廟平利陷平利廟平利陷平利",
    天府: "廟得廟得旺廟得旺廟得廟廟", 太陰: "旺陷陷陷不不利不旺廟廟廟", 貪狼: "平利廟陷旺廟平利廟陷旺廟",
    巨門: "廟廟陷旺旺不廟廟陷旺旺不", 天相: "廟陷得得廟得廟陷得得廟廟", 天梁: "廟廟廟陷廟旺陷得廟陷廟旺",
    七殺: "廟旺廟平旺廟廟廟廟平旺廟", 破軍: "得陷旺平廟旺得陷旺平廟旺",
  };
  const BRIGHT_V = { 廟: 0.6, 旺: 0.4, 得: 0.15, 利: 0.1, 平: 0, 不: -0.3, 陷: -0.6 };
  const brightOf = (star, b) => BRIGHT[star] ? BRIGHT[star][mod(b - 2, 12)] : "";
  function rawScore(p) {
    let s = 0; const items = [];
    const add = (label, v) => { s += v; items.push({ label, v }); };
    p.lucky.forEach(x => add(x.name, 1));
    p.sha.forEach(x => add(x.name, -1));
    p.minor.filter(x => x.name === "天馬").forEach(() => add("天馬", 0.5));
    [...p.major, ...p.lucky].forEach(x => { if (x.hua) add(`${x.name}化${x.hua}`, { 祿: 1.5, 權: 1, 科: 1, 忌: -1.5 }[x.hua]); });
    if (!p.major.length) add("空宮（無主星）", -0.5);
    else {
      const v = p.major.reduce((a, x) => a + (BRIGHT_V[x.bright] || 0), 0) / p.major.length;
      if (v) add(`主星亮度（${p.major.map(x => x.name + x.bright).join("、")}）`, Math.round(v * 100) / 100);
    }
    return { s, items };
  }
  function scorePalaces(palaces, byBranch) {
    palaces.forEach(p => {
      const own = rawScore(p);
      const opp = rawScore(byBranch(p.branch + 6)), t1 = rawScore(byBranch(p.branch + 4)), t2 = rawScore(byBranch(p.branch - 4));
      const total = own.s + 0.6 * opp.s + 0.4 * (t1.s + t2.s);
      p.score = Math.round(total * 10) / 10;
      p.index = Math.max(5, Math.min(95, Math.round(50 + 9 * total)));
      p.scoreItems = own.items;
    });
  }

  // 運限：大限、流年
  function horoscope(c, year) {
    const age = year - c.lunar.year + 1; // 虛歲
    const dec = c.palaces.find(p => age >= p.decade[0] && age <= p.decade[1]) || null;
    const yStem = mod(year - 4, 10), yBranch = mod(year - 4, 12);
    const liuMing = c.byBranch(yBranch);
    const where = (stem) => SIHUA[STEMS[stem]].map((star, i) => {
      const p = c.palaces.find(pp => [...pp.major, ...pp.lucky].some(s => s.name === star));
      return { hua: HUA[i], star, palace: p ? p.name : "（不在盤上）", branch: p ? p.branch : null };
    });
    return {
      year, age, gz: STEMS[yStem] + BRANCHES[yBranch], decade: dec, liuMing,
      decadeSihua: dec ? where(dec.stem) : [], yearSihua: where(yStem),
      decadeStem: dec ? STEMS[dec.stem] : "",
    };
  }

  // ---------- 流月 ----------
  // 斗君：由流年命宮起正月，逆數至生月，再由該宮起子時順數至生時，即流年正月所在；流月依序順行。
  // 流月四化以流月命宮的宮干起。指數為規則加權估計。
  const TOPIC = {
    命宮: ["自身狀態", "機會多、人緣佳、做事順手", "情緒與判斷容易失準，凡事三思"],
    兄弟: ["手足、同事、現金周轉", "同事手足相助，資金周轉順", "現金周轉吃緊，避免借貸與作保"],
    夫妻: ["感情、配偶、合作夥伴", "感情和睦，合作順利", "感情易起誤會，合夥意見分歧"],
    子女: ["子女、部屬、投資合夥", "部屬得力，投資有收穫", "投資合夥易虧，留意子女與部屬狀況"],
    財帛: ["收入與花費", "收入增加，適合談價、爭取報酬", "易破財或大筆支出，守住現金"],
    疾厄: ["健康與身心", "身體狀況好轉", "身心疲勞，注意作息與健康檢查"],
    遷移: ["外出、對外關係", "外出洽公有利，外地有貴人", "外出交通、口舌是非要小心"],
    交友: ["朋友、客戶、人脈", "人脈帶財，客戶支持", "朋友客戶糾紛，慎防被拖累"],
    官祿: ["工作與事業", "工作順利，有表現或升遷機會", "工作阻礙或變動，壓力大"],
    田宅: ["家宅、不動產、財庫", "家宅平順，利置產存錢", "家中支出或房產問題"],
    福德: ["心情、享受、精神", "心情愉快，有享受", "心情煩悶、睡眠不佳"],
    父母: ["上司、長輩、文書合約", "長輩上司提攜，文書順利", "上司長輩壓力，合約文書易出錯"],
  };
  function monthlyHoroscope(c, year) {
    const yh = horoscope(c, year);
    const yb = mod(year - 4, 12), ys = mod(year - 4, 10);
    const first = mod(yb - (c.monthUsed - 1) + c.hourIdx, 12);
    const yearHua = yh.yearSihua; // [{hua, star, palace, branch}]
    const yJi = yearHua.find(x => x.hua === "忌"), yLu = yearHua.find(x => x.hua === "祿");
    const natalLu = c.palaces.filter(p => [...p.major, ...p.lucky].some(s => s.hua === "祿")).map(p => p.branch);
    // 月份起訖（國曆）
    const starts = [];
    for (let m = 1; m <= 12; m++) {
      try { starts.push({ m, d: lunarToSolar(year, m, 1, false) }); } catch { starts.push({ m, d: null }); }
      try { const l = lunarToSolar(year, m, 1, true); starts.push({ m, leap: true, d: l }); } catch { }
    }
    let nextYear; try { nextYear = lunarToSolar(year + 1, 1, 1, false); } catch { nextYear = null; }
    const dn = o => o ? dayNo(o.y, o.m, o.d) : null;
    const fmt = n => { const o = dateFromDayNo(n); return `${o.m}/${o.d}`; };
    const months = [];
    for (let m = 1; m <= 12; m++) {
      const b = mod(first + m - 1, 12), p = c.byBranch(b);
      const idx = starts.findIndex(x => x.m === m && !x.leap);
      let from = dn(starts[idx].d), to = idx + 1 < starts.length ? dn(starts[idx + 1].d) - 1 : dn(nextYear) - 1;
      let leapNote = "";
      const leap = starts.find(x => x.m === m && x.leap);
      if (leap) { to = dn(leap.d) + 14; leapNote = `閏${m}月前半（至 ${fmt(to)}）併入本月，後半併入下月`; }
      const prevLeap = starts.find(x => x.m === m - 1 && x.leap);
      if (prevLeap) from = dn(prevLeap.d) + 15;
      const sh = SIHUA[STEMS[p.stem]];
      const hua = sh.map((star, i) => {
        const pp = c.palaces.find(q => [...q.major, ...q.lucky].some(s => s.name === star));
        return { hua: HUA[i], star, palace: pp ? pp.name : null, branch: pp ? pp.branch : null };
      });
      const san = [b, b + 4, b - 4].map(x => mod(x, 12)), opp = mod(b + 6, 12);
      let s = p.score * 0.5; const why = [];
      const add = (v, t) => { s += v; why.push({ v, t }); };
      if (p.score) why.push({ v: Math.round(p.score * 5) / 10, t: `流月命宮${p.name}本身星曜` });
      hua.forEach(h => {
        if (h.branch == null) return;
        const near = san.includes(h.branch) || h.branch === opp;
        const self = h.branch === b;
        if (h.hua === "祿") add(near ? 1.5 : 0.5, `${h.star}化祿入${h.palace}`);
        if (h.hua === "祿" && yJi && yJi.star === h.star) add(1.5, `${h.star}化祿解流年化忌`);
        if (h.hua === "權") add(near ? 1 : 0.3, `${h.star}化權入${h.palace}`);
        if (h.hua === "科") add(near ? 0.8 : 0.3, `${h.star}化科入${h.palace}`);
        if (h.hua === "忌") {
          let v = self ? -2 : h.branch === opp ? -2 : san.includes(h.branch) ? -1 : -0.5;
          let t = `${h.star}化忌${self ? "入流月命宮" : h.branch === opp ? `入${h.palace}沖流月命宮` : `入${h.palace}`}`;
          if (h.palace === "財帛") { v -= 1; t += "（破財）"; }
          if (natalLu.includes(h.branch)) { v -= 0.5; t += "（與生年化祿同宮）"; }
          if (yJi && yJi.branch === h.branch) { v -= 1; t += "（與流年化忌疊）"; }
          add(v, t);
        }
      });
      if (yJi && yJi.branch != null) {
        if (yJi.branch === b) add(-1.5, `流年${yJi.star}化忌在流月命宮`);
        else if (yJi.branch === opp) add(-1.5, `流年${yJi.star}化忌沖流月命宮`);
      }
      if (yLu && yLu.branch != null && (san.includes(yLu.branch) || yLu.branch === opp)) add(1, `流年${yLu.star}化祿照流月命宮`);
      const index = Math.max(5, Math.min(95, Math.round(50 + 8 * s)));
      const luck = index >= 75 ? "大吉" : index >= 65 ? "吉" : index >= 58 ? "小吉" : index >= 48 ? "平" : index >= 40 ? "小凶" : "凶";
      const tips = [];
      hua.forEach(h => { if (h.palace && (h.hua === "祿" || h.hua === "忌")) tips.push({ good: h.hua === "祿", text: `${h.hua === "祿" ? "宜" : "防"}：${TOPIC[h.palace][h.hua === "祿" ? 1 : 2]}（${h.star}化${h.hua}入${h.palace}）` }); });
      if (yJi && (yJi.branch === b || yJi.branch === opp)) tips.push({ good: false, text: `防：流年${yJi.star}化忌${yJi.branch === b ? "在" : "沖"}本月命宮，${TOPIC[yJi.palace][2]}` });
      const monthStem = mod((ys % 5) * 2 + 2 + (m - 1), 10), monthBranch = mod(m + 1, 12);
      months.push({
        m, gz: STEMS[monthStem] + BRANCHES[monthBranch], branch: b, palace: p, palaceStem: STEMS[p.stem], hua,
        from: from != null ? fmt(from) : "", to: to != null ? fmt(to) : "", leapNote,
        index, luck, score: Math.round(s * 10) / 10, why, tips, topic: TOPIC[p.name][0],
      });
    }
    return { year, gz: yh.gz, firstBranch: first, months, yearHua };
  }

  // ---------- 格局 ----------
  function patterns(c) {
    const P = c.palaces, ming = P[0], byB = c.byBranch;
    const san = [ming, byB(ming.branch + 6), byB(ming.branch + 4), byB(ming.branch - 4)];
    const allIn = list => list.flatMap(p => [...p.major, ...p.lucky, ...p.sha, ...p.minor]);
    const has = (list, name) => allIn(list).some(x => x.name === name);
    const starIn = (p, name) => [...p.major, ...p.lucky, ...p.sha, ...p.minor].find(x => x.name === name);
    const out = [];
    const add = (name, good, desc) => out.push({ name, good, desc });
    const L = byB(ming.branch - 1), R = byB(ming.branch + 1);
    const flank = (a, b) => (starIn(L, a) && starIn(R, b)) || (starIn(L, b) && starIn(R, a));
    if (starIn(ming, "紫微") && starIn(ming, "天府")) add("紫府同宮", true, "命宮紫微天府同宮，穩重有領導力，一生衣祿豐足。");
    else if (has(san, "紫微") && has(san, "天府")) add("紫府朝垣", true, "命宮三方會紫微、天府，格局穩健，有貴氣與資源。");
    if (["七殺", "破軍", "貪狼"].every(n => has(san, n))) add("殺破狼", null, "三方會殺破狼，人生多變動、宜開創；起伏大，衝勁強。");
    if (["天機", "太陰", "天同", "天梁"].every(n => has(san, n))) add("機月同梁", true, "適合公職、企劃、專業與穩定體系，靠腦力與資歷累積。");
    if (has(san, "天府") && has(san, "天相") && !(starIn(ming, "紫微") && starIn(ming, "天府"))) add("府相朝垣", true, "三方會天府天相，得人支持，財庫與名位穩定。");
    const sun = allIn(san).find(x => x.name === "太陽"), moon = allIn(san).find(x => x.name === "太陰");
    if (sun && moon) {
      if (/[廟旺]/.test(sun.bright) && /[廟旺]/.test(moon.bright)) add("日月並明", true, "太陽太陰皆明亮會命，聰明有名望，事業順遂。");
      if (/[陷不]/.test(sun.bright) && /[陷不]/.test(moon.bright)) add("日月反背", false, "太陽太陰皆失輝，勞心勞力、先難後易，宜晚發與外地發展。");
    }
    const juri = byB(2); if (starIn(juri, "巨門") && starIn(juri, "太陽") && san.includes(juri)) add("巨日同宮（寅）", true, "巨門太陽同在寅宮會命，口才與名聲俱佳，利公職、教育、法律、傳播。");
    if (starIn(ming, "巨門") && (ming.branch === 0 || ming.branch === 6) && ming.major.some(x => x.hua && x.hua !== "忌")) add("石中隱玉", true, "巨門在子午坐命逢祿權科，才華內斂、大器晚成。");
    if (starIn(ming, "紫微") && has(san, "左輔") && has(san, "右弼")) add("君臣慶會", true, "紫微得左輔右弼會照，有領導力、得部屬擁戴。");
    const huaIn = h => san.some(p => [...p.major, ...p.lucky].some(x => x.hua === h));
    if (huaIn("祿") && huaIn("權") && huaIn("科")) add("三奇加會", true, "生年祿權科齊會命宮三方，名利雙收的好格局。");
    if (san.some(p => (starIn(p, "祿存") || [...p.major, ...p.lucky].some(x => x.hua === "祿")) && starIn(p, "天馬"))) add("祿馬交馳", true, "祿與天馬同宮會命，動中求財，外出、業務、貿易有利。");
    if (has(san, "祿存") && huaIn("祿")) add("雙祿交流", true, "祿存與化祿同會命宮三方，財源多、善理財。");
    if (san.some(p => starIn(p, "貪狼") && starIn(p, "火星"))) add("火貪格", true, "貪狼遇火星，主突發的機會與橫財，但來得快也去得快。");
    if (san.some(p => starIn(p, "貪狼") && starIn(p, "鈴星"))) add("鈴貪格", true, "貪狼遇鈴星，主意外的機會與突破，宜把握、勿貪多。");
    const opp = byB(ming.branch + 6);
    if ((starIn(ming, "天魁") && starIn(opp, "天鉞")) || (starIn(ming, "天鉞") && starIn(opp, "天魁"))) add("坐貴向貴", true, "天魁天鉞分坐命遷，一生多貴人提攜。");
    if (flank("天魁", "天鉞")) add("魁鉞夾命", true, "命宮被天魁天鉞所夾，貴人運強。");
    if (flank("左輔", "右弼")) add("左右夾命", true, "命宮被左輔右弼所夾，得助力、人緣好。");
    if (flank("文昌", "文曲")) add("昌曲夾命", true, "命宮被文昌文曲所夾，聰明、利考試文書。");
    if (flank("擎羊", "陀羅")) add("羊陀夾命", false, "命宮被擎羊陀羅所夾（祿存坐命），守財有餘、開創受制，宜穩紮穩打。");
    if (flank("地空", "地劫")) add("空劫夾命", false, "命宮被地空地劫所夾，理想多、現實易落空，理財宜保守。");
    if (flank("火星", "鈴星")) add("火鈴夾命", false, "命宮被火星鈴星所夾，脾氣急、易遇突發壓力。");
    P.forEach(p => { if ([...p.major, ...p.lucky].some(x => x.hua === "忌")) { const l = byB(p.branch - 1), r = byB(p.branch + 1); if ((starIn(l, "擎羊") && starIn(r, "陀羅")) || (starIn(l, "陀羅") && starIn(r, "擎羊"))) add(`羊陀夾忌（${p.name}）`, false, `${p.name}的化忌被擎羊陀羅所夾，這方面最容易受困，宜特別留意。`); } });
    if (!ming.major.length) add("命無正曜", null, `命宮無主星，借對宮${opp.major.map(x => x.name).join("、") || "—"}論，個性較隨環境調整，可塑性高。`);
    if (ming.major.concat(ming.lucky).some(x => x.hua === "忌")) add("化忌坐命", false, "生年化忌在命宮，執著心重、凡事較辛苦，但也最能專注深耕。");
    if (starIn(ming, "地空") || starIn(ming, "地劫")) add("命逢空劫", false, "命宮有地空或地劫，想法獨特、不按牌理，錢財宜保守。");
    if (has(san, "文昌") && has(san, "文曲")) add("文星拱命", true, "文昌文曲會命，才學佳，利考試、文書、專業證照。");
    return out;
  }

  // ---------- 主題問事 ----------
  const TOPICS = [
    { id: "overall", name: "整體運勢", palace: "命宮" }, { id: "career", name: "事業工作", palace: "官祿" },
    { id: "wealth", name: "財運收入", palace: "財帛" }, { id: "love", name: "感情婚姻", palace: "夫妻" },
    { id: "health", name: "健康身體", palace: "疾厄" }, { id: "home", name: "置產家庭", palace: "田宅" },
    { id: "people", name: "人際貴人", palace: "交友" }, { id: "travel", name: "出行遷動", palace: "遷移" },
    { id: "study", name: "考試文書", palace: "父母" }, { id: "child", name: "子女投資", palace: "子女" },
  ];
  // 四化落點對某宮的影響：落本宮最重，沖照（對宮）次之，三合再次之
  function huaHits(list, b, label) {
    let s = 0; const why = [];
    list.forEach(h => {
      if (h.branch == null) return;
      const own = h.branch === b, opp = h.branch === mod(b + 6, 12), tri = h.branch === mod(b + 4, 12) || h.branch === mod(b - 4, 12);
      let v = 0, w = "";
      if (h.hua === "祿") { v = own ? 1.5 : opp || tri ? 0.6 : 0; w = own ? "入" : "照"; }
      if (h.hua === "權") { v = own ? 1 : opp || tri ? 0.4 : 0; w = own ? "入" : "照"; }
      if (h.hua === "科") { v = own ? 0.8 : opp || tri ? 0.3 : 0; w = own ? "入" : "照"; }
      if (h.hua === "忌") { v = own ? -2 : opp ? -1.5 : tri ? -0.6 : 0; w = own ? "入" : opp ? "沖" : "照"; }
      if (v) { s += v; why.push({ v, t: `${label}${h.star}化${h.hua}${w}` }); }
    });
    return { s, why };
  }
  const locate = (c, stem) => SIHUA[STEMS[stem]].map((star, i) => {
    const p = c.palaces.find(q => [...q.major, ...q.lucky].some(x => x.name === star));
    return { hua: HUA[i], star, branch: p ? p.branch : null, palace: p ? p.name : null };
  });
  function topicAnalysis(c, topicId, year) {
    const T = TOPICS.find(t => t.id === topicId) || TOPICS[0];
    const ti = PALACE_NAMES.indexOf(T.palace);
    const natal = c.palaces[ti];
    const h = horoscope(c, year);
    const why = [];
    let s = natal.score * 0.4;
    why.push({ v: Math.round(natal.score * 4) / 10, t: `本命${T.palace}（${natal.major.map(x => x.name + x.bright).join("、") || "空宮"}）基礎` });
    let decP = null, yearP = null;
    if (h.decade) {
      const db = mod(h.decade.branch - ti, 12); decP = c.byBranch(db);
      const dl = locate(c, h.decade.stem);
      s += decP.score * 0.3; why.push({ v: Math.round(decP.score * 3) / 10, t: `大限${T.palace}落本命${decP.name}（星曜${decP.score >= 0 ? "有利" : "偏弱"}）` });
      const r1 = huaHits(dl, db, "大限"); s += r1.s; why.push(...r1.why);
    }
    const yb = mod(year - 4, 12), ys = mod(year - 4, 10);
    const yp = mod(yb - ti, 12); yearP = c.byBranch(yp);
    const yl = locate(c, ys);
    s += yearP.score * 0.3; why.push({ v: Math.round(yearP.score * 3) / 10, t: `流年${T.palace}落本命${yearP.name}（星曜${yearP.score >= 0 ? "有利" : "偏弱"}）` });
    const r2 = huaHits(yl, yp, "流年"); s += r2.s; why.push(...r2.why);
    if (yp !== natal.branch) { const r3 = huaHits(yl, natal.branch, "流年→本命"); s += r3.s * 0.5; r3.why.forEach(w => why.push({ v: w.v * 0.5, t: w.t })); }
    const index = Math.max(5, Math.min(95, Math.round(50 + 8 * s)));
    // 逐月：流月四化對「流月的主題宮」與「本命主題宮」的影響
    const mh = monthlyHoroscope(c, year);
    const months = mh.months.map(m => {
      const mb = mod(m.branch - ti, 12);
      const ml = m.hua.map(x => ({ ...x }));
      const a = huaHits(ml, mb, ""), b2 = huaHits(ml, natal.branch, ""), cY = huaHits(yl, mb, "");
      const v = c.byBranch(mb).score * 0.4 + a.s + b2.s * 0.5 + cY.s * 0.5;
      return { m: m.m, from: m.from, to: m.to, gz: m.gz, palace: c.byBranch(mb).name, v: Math.round(v * 10) / 10, index: Math.max(5, Math.min(95, Math.round(50 + 8 * v))) };
    });
    const sorted = months.slice().sort((a, b) => b.v - a.v);
    return {
      topic: T, year, gz: h.gz, age: h.age, index, score: Math.round(s * 10) / 10, why: why.filter(w => w.v),
      natal, decadePalace: decP, yearPalace: yearP, decade: h.decade, yearSihua: yl, months,
      best: sorted.slice(0, 3), worst: sorted.slice(-2).reverse(),
      luck: index >= 75 ? "大吉" : index >= 65 ? "吉" : index >= 55 ? "小吉" : index >= 45 ? "平" : index >= 35 ? "小凶" : "凶",
    };
  }
  function yearlyCurve(c, topicId, from, n) {
    const out = [];
    for (let y = from; y < from + n; y++) { const t = topicAnalysis(c, topicId, y); out.push({ year: y, gz: t.gz, age: t.age, index: t.index, decade: t.decade ? t.decade.name : "" }); }
    return out;
  }

  root.Ziwei = {
    STEMS, BRANCHES, HOURS, PALACE_NAMES, LUCKY, SHA, SIHUA,
    solarToLunar, lunarToSolar, chart, horoscope, monthlyHoroscope, patterns, topicAnalysis, yearlyCurve, TOPICS, BRIGHT, resolveHour, segment, termDay,
  };
})(typeof window !== "undefined" ? window : globalThis);
