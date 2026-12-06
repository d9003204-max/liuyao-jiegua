// 六爻（京房納甲）排盤與規則推斷引擎。純函式，無外部依賴。
// 爻值：6 老陰（動）、7 少陽、8 少陰、9 老陽（動）。陣列由初爻（下）到上爻。
(function (root) {
  const STEMS = "甲乙丙丁戊己庚辛壬癸".split("");
  const BRANCHES = "子丑寅卯辰巳午未申酉戌亥".split("");
  const WX = ["木", "火", "土", "金", "水"];
  const BRANCH_WX = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
  const STEM_WX = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];

  // 八卦：爻由下而上；五行；先天數；納甲（內卦天干、內卦地支、外卦天干、外卦地支）
  const TRI = {
    乾: { bits: [1, 1, 1], wx: 3, xt: 1, sym: "☰", nature: "天", inS: "甲", inB: "子寅辰", outS: "壬", outB: "午申戌" },
    兌: { bits: [1, 1, 0], wx: 3, xt: 2, sym: "☱", nature: "澤", inS: "丁", inB: "巳卯丑", outS: "丁", outB: "亥酉未" },
    離: { bits: [1, 0, 1], wx: 1, xt: 3, sym: "☲", nature: "火", inS: "己", inB: "卯丑亥", outS: "己", outB: "酉未巳" },
    震: { bits: [1, 0, 0], wx: 0, xt: 4, sym: "☳", nature: "雷", inS: "庚", inB: "子寅辰", outS: "庚", outB: "午申戌" },
    巽: { bits: [0, 1, 1], wx: 0, xt: 5, sym: "☴", nature: "風", inS: "辛", inB: "丑亥酉", outS: "辛", outB: "未巳卯" },
    坎: { bits: [0, 1, 0], wx: 4, xt: 6, sym: "☵", nature: "水", inS: "戊", inB: "寅辰午", outS: "戊", outB: "申戌子" },
    艮: { bits: [0, 0, 1], wx: 2, xt: 7, sym: "☶", nature: "山", inS: "丙", inB: "辰午申", outS: "丙", outB: "戌子寅" },
    坤: { bits: [0, 0, 0], wx: 2, xt: 8, sym: "☷", nature: "地", inS: "乙", inB: "未巳卯", outS: "癸", outB: "丑亥酉" },
  };
  const TRI_NAMES = Object.keys(TRI);
  const XT_ORDER = ["坤", "乾", "兌", "離", "震", "巽", "坎", "艮"]; // 先天數 mod 8（0 視為 8＝坤）
  const triOf = bits => TRI_NAMES.find(n => TRI[n].bits.join("") === bits.join(""));

  const LIUQIN = ["兄弟", "子孫", "妻財", "官鬼", "父母"]; // 相對於宮五行之差 0..4（我生=子孫，我克=妻財，克我=官鬼，生我=父母）
  const relIdx = (me, other) => (other - me + 5) % 5; // 0 同 1 我生 2 我克 3 克我 4 生我
  const LIUSHEN = ["青龍", "朱雀", "勾陳", "螣蛇", "白虎", "玄武"];
  const LIUSHEN_START = [0, 0, 1, 1, 2, 3, 4, 4, 5, 5];

  const chong = (a, b) => (a - b + 12) % 12 === 6;
  const he = (a, b) => (a + b) % 12 === 1;
  const sheng = (a, b) => (b - a + 5) % 5 === 1; // a 生 b（五行索引）
  const ke = (a, b) => (b - a + 5) % 5 === 2;   // a 克 b

  // 十二長生：長生、墓、絕所在地支（水土同宮）
  const CHANGSHENG = { 0: 11, 1: 2, 2: 8, 3: 5, 4: 8 };
  const MU = { 0: 7, 1: 10, 2: 4, 3: 1, 4: 4 };
  const JUE = { 0: 8, 1: 11, 2: 5, 3: 2, 4: 5 };
  const JIN = { 11: 0, 2: 3, 5: 6, 8: 9, 1: 4, 4: 7, 7: 10, 10: 1 }; // 化進神：亥→子、寅→卯、巳→午、申→酉、丑→辰、辰→未、未→戌、戌→丑

  // ---------- 卦象 ----------
  const hexKey = bits => bits.join("");
  const HEX = {}; // key -> {idx, name, upper, lower}
  root.ZHOUYI.forEach((h, i) => {
    const key = hexKey([...TRI[h[2]].bits, ...TRI[h[1]].bits]);
    HEX[key] = { idx: i, no: i + 1, name: h[0], upper: h[1], lower: h[2] };
  });
  function fullName(h) {
    if (h.upper === h.lower) return h.name + "為" + TRI[h.upper].nature;
    return TRI[h.upper].nature + TRI[h.lower].nature + h.name;
  }

  // 八宮：由純卦依次變爻生成，記錄所屬宮與世爻
  const PALACE = {}; // key -> {palace, gen, shi}
  TRI_NAMES.forEach(p => {
    const b = [...TRI[p].bits, ...TRI[p].bits];
    const put = (gen, shi) => { PALACE[hexKey(b)] = { palace: p, gen, shi }; };
    put("八純", 6);
    ["一世", "二世", "三世", "四世", "五世"].forEach((g, i) => { b[i] ^= 1; put(g, i + 1); });
    b[3] ^= 1; put("遊魂", 4);
    for (let i = 0; i < 3; i++) b[i] ^= 1; put("歸魂", 3);
  });

  function najia(bits) {
    const lo = TRI[triOf(bits.slice(0, 3))], up = TRI[triOf(bits.slice(3))];
    return [0, 1, 2, 3, 4, 5].map(i => {
      const t = i < 3 ? lo : up;
      const s = i < 3 ? t.inS : t.outS;
      const br = (i < 3 ? t.inB : t.outB)[i % 3];
      return { stem: s, branch: BRANCHES.indexOf(br) };
    });
  }

  // ---------- 曆法：日干支、節氣月建 ----------
  function jdn(y, m, d) {
    const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
    return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  }
  function sunLongitude(jd) {
    const n = jd - 2451545.0, rad = Math.PI / 180;
    const L = 280.46 + 0.9856474 * n, g = (357.528 + 0.9856003 * n) * rad;
    return (((L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) % 360) + 360) % 360;
  }
  const TERMS = ["立春", "驚蟄", "清明", "立夏", "芒種", "小暑", "立秋", "白露", "寒露", "立冬", "大雪", "小寒"];
  // date: "YYYY-MM-DD"；time: "HH:MM"（台灣時間，選填）
  function calendar(date, time) {
    const [y, m, d] = date.split("-").map(Number);
    const [hh, mi] = (time || "12:00").split(":").map(Number);
    const J = jdn(y, m, d);
    const dayGz = ((J - 2415021 + 10) % 60 + 60) % 60; // 1900-01-01 甲戌
    const jd = J - 0.5 + (hh - 8 + mi / 60) / 24;
    const lam = sunLongitude(jd);
    const mIdx = Math.floor((((lam - 315) % 360) + 360) % 360 / 30); // 0 = 寅月
    const monthBranch = (2 + mIdx) % 12;
    // 節氣年：立春前屬上一年
    let sy = y;
    if (m <= 2 && mIdx >= 10) sy = y - 1;
    const yearGz = (((sy - 4) % 60) + 60) % 60;
    const yStem = yearGz % 10;
    const monthStem = ((yStem % 5) * 2 + 2 + mIdx) % 10;
    const xunHead = dayGz - (dayGz % 10);
    const kong = [(xunHead + 10) % 12, (xunHead + 11) % 12];
    return {
      date, time: time || "",
      yearGz: STEMS[yearGz % 10] + BRANCHES[yearGz % 12],
      monthStem, monthBranch, month: STEMS[monthStem] + BRANCHES[monthBranch],
      dayStem: dayGz % 10, dayBranch: dayGz % 12, day: STEMS[dayGz % 10] + BRANCHES[dayGz % 12],
      kong, kongText: kong.map(k => BRANCHES[k]).join(""),
      term: TERMS[mIdx],
    };
  }

  // ---------- 排盤 ----------
  const POS = ["初", "二", "三", "四", "五", "上"];
  function lineLabel(i, yang) {
    const n = yang ? "九" : "六";
    return i === 0 ? "初" + n : i === 5 ? "上" + n : n + POS[i];
  }

  function cast(values, cal) {
    const bits = values.map(v => (v === 7 || v === 9 ? 1 : 0));
    const moving = values.map(v => v === 6 || v === 9);
    const chBits = bits.map((b, i) => (moving[i] ? b ^ 1 : b));
    const hasMove = moving.some(Boolean);
    const ben = HEX[hexKey(bits)], bian = hasMove ? HEX[hexKey(chBits)] : null;
    const pal = PALACE[hexKey(bits)];
    const palWx = TRI[pal.palace].wx;
    const nj = najia(bits), chNj = najia(chBits);
    const shi = pal.shi - 1, ying = (shi + 3) % 6;
    const ls0 = LIUSHEN_START[cal.dayStem];

    const lines = nj.map((n, i) => {
      const wx = BRANCH_WX[n.branch];
      const L = {
        i, pos: POS[i], label: lineLabel(i, bits[i]), yang: !!bits[i], moving: moving[i], value: values[i],
        stem: n.stem, branch: n.branch, gz: n.stem + BRANCHES[n.branch], wx, wxName: WX[wx],
        liuqin: LIUQIN[relIdx(palWx, wx)], liushen: LIUSHEN[(ls0 + i) % 6],
        shi: i === shi, ying: i === ying,
      };
      if (moving[i]) {
        const c = chNj[i], cwx = BRANCH_WX[c.branch];
        L.change = { stem: c.stem, branch: c.branch, gz: c.stem + BRANCHES[c.branch], wx: cwx, wxName: WX[cwx], liuqin: LIUQIN[relIdx(palWx, cwx)], yang: !!chBits[i] };
      }
      return L;
    });

    // 伏神：本卦缺的六親，取本宮純卦同位之爻
    const present = new Set(lines.map(l => l.liuqin));
    const pureBits = [...TRI[pal.palace].bits, ...TRI[pal.palace].bits];
    const pureNj = najia(pureBits);
    const fushen = [];
    pureNj.forEach((n, i) => {
      const wx = BRANCH_WX[n.branch], lq = LIUQIN[relIdx(palWx, wx)];
      if (!present.has(lq)) {
        fushen.push({ i, liuqin: lq, gz: n.stem + BRANCHES[n.branch], branch: n.branch, wx, wxName: WX[wx], fei: lines[i] });
      }
    });

    lines.forEach(l => evaluate(l, cal, lines));
    fushen.forEach(f => evaluate(f, cal, lines, true));

    const hu = HEX[hexKey([bits[1], bits[2], bits[3], bits[2], bits[3], bits[4]])];
    const sixChong = [0, 1, 2].every(i => chong(lines[i].branch, lines[i + 3].branch));
    const sixHe = [0, 1, 2].every(i => he(lines[i].branch, lines[i + 3].branch));
    let bianChong = false, bianHe = false;
    if (bian) {
      const cb = chNj.map(n => n.branch);
      bianChong = [0, 1, 2].every(i => chong(cb[i], cb[i + 3]));
      bianHe = [0, 1, 2].every(i => he(cb[i], cb[i + 3]));
    }
    return {
      values, bits, chBits, moving, hasMove, ben, bian, hu, cal,
      benName: fullName(ben), bianName: bian ? fullName(bian) : "", huName: fullName(hu),
      palace: pal.palace, palaceWx: WX[palWx], gen: pal.gen, shi, ying,
      lines, fushen, sixChong, sixHe, bianChong, bianHe,
    };
  }

  // 旺衰評估（月建、日辰、旬空、動變）
  function evaluate(l, cal, lines, isFu) {
    const tags = [], parts = [], ctags = [];
    let score = 0;
    const add = (t, d) => { tags.push(t); if (d) { score += d; parts.push({ label: t, d }); } };
    const cadd = (t, d) => { ctags.push(t); if (d) { score += d; parts.push({ label: "變爻" + t, d }); } };
    const mWx = BRANCH_WX[cal.monthBranch], dWx = BRANCH_WX[cal.dayBranch];
    // 月令
    if (l.branch === cal.monthBranch) { add("臨月建", 2.5); }
    else if (chong(cal.monthBranch, l.branch)) { add("月破", -3); l.yuepo = true; }
    else if (mWx === l.wx) { add("月令比旺", 2); }
    else if (sheng(mWx, l.wx)) { add("得月生(相)", 1); }
    else if (sheng(l.wx, mWx)) { add("休於月", -0.5); }
    else if (ke(l.wx, mWx)) { add("囚於月", -1); }
    else if (ke(mWx, l.wx)) { add("月克(死)", -2); }
    if (he(cal.monthBranch, l.branch)) tags.push("月合");
    // 日辰
    if (l.branch === cal.dayBranch) { add("臨日辰", 2); }
    else if (dWx === l.wx) { add("日扶", 1); }
    else if (sheng(dWx, l.wx)) { add("日生", 1); }
    else if (ke(dWx, l.wx)) { add("日克", -1); }
    else if (sheng(l.wx, dWx)) { add("洩於日", -0.5); }
    if (he(cal.dayBranch, l.branch)) tags.push("日合");
    if (CHANGSHENG[l.wx] === cal.dayBranch) { add("長生於日", 0.5); }
    if (MU[l.wx] === cal.dayBranch) { add("入日墓", -0.5); l.mu = true; }
    if (JUE[l.wx] === cal.dayBranch) { add("絕於日", -1); }
    if (chong(cal.dayBranch, l.branch) && !l.yuepo) {
      if (l.moving) tags.push("動逢日沖(沖散)");
      else if (score > 0) { tags.push("暗動"); l.andong = true; }
      else { add("日破", -1); }
    }
    // 旬空
    if (cal.kong.includes(l.branch)) {
      l.kong = true;
      if (l.moving || score > 0) tags.push("旬空(動或旺為假空，出空填實可用)");
      else { add("旬空(衰而空為真空)", -1.5); }
    }
    // 動變
    if (!isFu && l.moving && l.change) {
      const c = l.change;
      if (sheng(c.wx, l.wx)) { cadd("回頭生", 1.5); }
      else if (ke(c.wx, l.wx)) { cadd("回頭克", -2); }
      else if (c.wx === l.wx) {
        if (JIN[l.branch] === c.branch) { cadd("化進神", 1); }
        else if (JIN[c.branch] === l.branch) { cadd("化退神", -1); }
        else ctags.push("化比和");
      } else if (sheng(l.wx, c.wx)) { cadd("化洩", -0.5); }
      else ctags.push("化出所克之爻");
      if (c.branch === l.branch) ctags.push("伏吟");
      if (chong(c.branch, l.branch)) ctags.push("反吟(化沖)");
      if (cal.kong.includes(c.branch)) { cadd("化空", -0.5); }
      if (chong(cal.monthBranch, c.branch)) { cadd("化月破", -1); }
      if (MU[l.wx] === c.branch) { cadd("化墓", -0.5); }
      if (JUE[l.wx] === c.branch) { cadd("化絕", -1); }
      if (CHANGSHENG[l.wx] === c.branch) { cadd("化長生", 0.5); }
      l.changeTags = ctags;
    }
    l.tags = tags;
    l.parts = parts;
    l.score = Math.round(score * 10) / 10;
    l.strength = score >= 2 ? "旺" : score >= 0.5 ? "偏旺" : score > -1 ? "平" : score > -2.5 ? "偏衰" : "衰";
  }

  // ---------- 用神 ----------
  const CATEGORIES = [
    { id: "self", name: "自身運勢／整體", yong: "世" },
    { id: "wealth", name: "求財／投資／生意", yong: "妻財" },
    { id: "stock", name: "股票／基金漲跌", yong: "妻財" },
    { id: "career", name: "工作／事業／升遷", yong: "官鬼" },
    { id: "job", name: "求職／面試／錄取", yong: "官鬼" },
    { id: "exam", name: "考試／文書／合約", yong: "父母" },
    { id: "house", name: "房屋／車輛／長輩", yong: "父母" },
    { id: "property", name: "買賣房屋／租屋", yong: "父母" },
    { id: "love", name: "感情／婚姻", yong: "love" },
    { id: "child", name: "子女／晚輩／寵物", yong: "子孫" },
    { id: "pregnancy", name: "懷孕／生育", yong: "子孫" },
    { id: "health", name: "健康／疾病", yong: "世" },
    { id: "friend", name: "朋友／兄弟／合夥", yong: "兄弟" },
    { id: "lawsuit", name: "官司／糾紛", yong: "官鬼" },
    { id: "lost", name: "失物／尋物", yong: "妻財" },
    { id: "travel", name: "出行／搬遷", yong: "世" },
    { id: "wait", name: "等人／尋人／對方會不會來", yong: "應" },
    { id: "other", name: "問他人／對方", yong: "應" },
  ];
  const YONG_REASON = {
    世: "問自身之事，以世爻為用神", 應: "問對方或他人，以應爻為用神", 妻財: "求財、投資、失物，以妻財為用神（男問感情亦取妻財）",
    官鬼: "工作、功名、官司，以官鬼為用神（女問感情亦取官鬼）", 父母: "文書、考試、房屋、車輛、長輩，以父母為用神",
    子孫: "子女、晚輩、生育，以子孫為用神", 兄弟: "兄弟、朋友、合夥，以兄弟為用神",
  };
  const YONG_OPTIONS = ["世", "應", "父母", "兄弟", "子孫", "妻財", "官鬼"];

  function pickYong(category, gender, override) {
    if (override) return override;
    const c = CATEGORIES.find(x => x.id === category) || CATEGORIES[0];
    if (c.yong === "love") return gender === "女" ? "官鬼" : "妻財";
    return c.yong;
  }

  function analyze(chart, opts) {
    const yongName = pickYong(opts.category, opts.gender, opts.yongOverride);
    const L = chart.lines;
    let cands;
    if (yongName === "世") cands = [L[chart.shi]];
    else if (yongName === "應") cands = [L[chart.ying]];
    else cands = L.filter(l => l.liuqin === yongName);
    let yong = null, viaFu = false;
    if (cands.length) {
      yong = [...cands].sort((a, b) =>
        (b.moving - a.moving) || ((b.shi || b.ying) - (a.shi || a.ying)) || (b.score - a.score))[0];
    } else {
      const f = chart.fushen.find(x => x.liuqin === yongName);
      if (f) { yong = f; viaFu = true; }
    }
    const notes = [];
    const result = { yongName, yong, viaFu, cands, notes };
    if (!yong) { notes.push("卦中與伏神皆未見用神，事情難以著力。"); result.verdict = "難斷"; result.score = -3; result.factors = [{ group: "用神", label: "卦中與伏神皆無用神", d: -3 }]; result.probability = toProbability(-3); return result; }

    const ywx = yong.wx;
    const yuanWx = (ywx + 4) % 5, jiWx = (ywx + 3) % 5, chouWx = (ywx + 2) % 5;
    const byWx = w => L.filter(l => l.wx === w && l !== yong);
    const yuan = byWx(yuanWx), ji = byWx(jiWx), chou = byWx(chouWx);
    result.yuanWx = WX[yuanWx]; result.jiWx = WX[jiWx]; result.chouWx = WX[chouWx];
    result.yuan = yuan; result.ji = ji;

    // 每一項影響因素都記錄加減分，最後換算成機率
    const factors = [];
    let s = 0;
    const F = (group, label, d) => { s += d; factors.push({ group, label, d }); };
    const yname = `用神${yong.liuqin}${yong.gz}`;
    (yong.parts || []).forEach(p => F("用神旺衰", `${yname} ${p.label}`, p.d));
    if (!(yong.parts || []).length) F("用神旺衰", `${yname} 無明顯生扶或克害`, 0);
    notes.push(`用神取「${yongName}」：${viaFu ? `本卦不現，伏於${yong.fei.label}${yong.fei.liuqin}${yong.fei.gz}之下的` : `${yong.label}`}${yong.liuqin}${yong.gz}${yong.wxName}，${yong.strength}（${yong.tags.join("、") || "無特殊"}）。`);
    if (viaFu) {
      const fei = yong.fei;
      F("伏神", "用神不現（伏藏）", -0.5);
      if (ke(fei.wx, yong.wx)) { notes.push("飛神克伏神，用神受壓不易出現。"); F("伏神", "飛神克伏神", -1); }
      else if (sheng(fei.wx, yong.wx)) { notes.push("飛神生伏神，伏神得助，有出現之機。"); F("伏神", "飛神生伏神", 0.5); }
      if (yong.score > 0) notes.push("伏神旺相，待沖飛、值日或飛神空破時可出。");
      else { notes.push("伏神衰弱，難以引出。"); F("伏神", "伏神衰弱難出", -0.5); }
    }
    if (yong.moving && yong.changeTags) notes.push(`用神發動，${yong.changeTags.join("、")}。`);
    if (yong.andong) notes.push("用神暗動，事情暗中已有變化。");

    const movYuan = yuan.filter(l => l.moving || l.andong);
    const movJi = ji.filter(l => l.moving || l.andong);
    movYuan.forEach(l => {
      const ok = l.score > -1 && !l.yuepo;
      notes.push(`原神${l.liuqin}${l.gz}（${l.label}）發動${ok ? "，生扶用神，有助力" : "，但本身衰破，生力有限"}。`);
      F("原神忌神", `原神${l.liuqin}${l.gz}發動${ok ? "生用" : "（衰破）"}`, ok ? 1.5 : 0.5);
    });
    movJi.forEach(l => {
      const strong = l.score > -1 && !l.yuepo;
      notes.push(`忌神${l.liuqin}${l.gz}（${l.label}）發動${strong ? "，克害用神，須防阻礙" : "，但忌神衰破，威脅較小"}。`);
      F("原神忌神", `忌神${l.liuqin}${l.gz}發動${strong ? "克用" : "（衰破）"}`, strong ? -2 : -0.5);
    });
    if (movYuan.length && movJi.length) { notes.push("原神、忌神同動：忌神生原神、原神生用神，形成接續相生，反主有救。"); F("原神忌神", "原忌同動，接續相生", 1.5); }
    const movChou = chou.filter(l => l.moving);
    if (movChou.length && !movJi.length) { notes.push("仇神發動，克制原神，間接不利。"); F("原神忌神", "仇神發動", -0.5); }

    // 三合局：動爻、動爻所變、日辰、月建湊齊三合，且至少兩個成員來自動爻
    const SANHE = [{ b: [8, 0, 4], wx: 4 }, { b: [11, 3, 7], wx: 0 }, { b: [2, 6, 10], wx: 1 }, { b: [5, 9, 1], wx: 3 }];
    const mvLines = L.filter(l => l.moving);
    const pool = new Map();
    const addPool = (b, src) => { if (!pool.has(b)) pool.set(b, []); pool.get(b).push(src); };
    mvLines.forEach(l => { addPool(l.branch, `${l.label}動`); addPool(l.change.branch, `${l.label}變`); });
    addPool(chart.cal.dayBranch, "日辰"); addPool(chart.cal.monthBranch, "月建");
    result.sanhe = [];
    SANHE.forEach(g => {
      if (!g.b.every(b => pool.has(b))) return;
      // 傳統成局條件：至少兩個成員由動爻本身提供（三爻皆動、兩動一變、兩動加日月）
      const movers = g.b.filter(b => pool.get(b).some(x => x.endsWith("動"))).length;
      if (movers < 2) return;
      const name = g.b.map(b => BRANCHES[b]).join("") + WX[g.wx] + "局";
      const src = g.b.map(b => `${BRANCHES[b]}（${pool.get(b)[0]}）`).join("、");
      const weak = g.b.some(b => chart.cal.kong.includes(b) || chong(chart.cal.monthBranch, b));
      result.sanhe.push(name);
      let d = 0, t;
      if (g.wx === ywx) { d = 2; t = "用神成局，力量大增"; }
      else if (sheng(g.wx, ywx)) { d = 1.5; t = "局生用神"; }
      else if (ke(g.wx, ywx)) { d = -2; t = "局克用神"; }
      else if (sheng(ywx, g.wx)) { d = -0.5; t = "局洩用神"; }
      else { d = 0; t = "用神克局，耗力"; }
      if (weak) d = d / 2;
      notes.push(`動爻會成三合${name}（${src}）：${t}${weak ? "；但其中有空破，待出空填實時才成局" : ""}。`);
      F("三合局", `三合${name}${t}`, d);
    });
    // 合與沖：日月、動爻對用神的合絆、沖散、化合
    if (!viaFu) {
      if (yong.moving && he(chart.cal.dayBranch, yong.branch)) { notes.push("用神發動而逢日合，為「合絆」：事情被牽住，常要等到沖開之日才動。"); F("合沖", "動而逢日合（合絆）", -0.3); }
      else if (!yong.moving && (he(chart.cal.dayBranch, yong.branch) || he(chart.cal.monthBranch, yong.branch)) && yong.score > 0) { notes.push("用神旺而逢日月相合，合而有情，主得人相助。"); F("合沖", "旺而逢合", 0.5); }
      mvLines.filter(l => l !== yong).forEach(l => {
        if (he(l.branch, yong.branch)) { notes.push(`${l.label}${l.liuqin}${l.gz}發動合用神：有人牽線促成，但也可能被牽絆。`); F("合沖", `${l.label}動合用神`, 0.3); }
        if (chong(l.branch, yong.branch) && !yong.moving) {
          if (yong.score > 0) { notes.push(`${l.label}${l.liuqin}${l.gz}發動沖用神：用神旺而被沖，為「沖起」，事情被推動。`); F("合沖", `${l.label}沖起用神`, 0.3); }
          else { notes.push(`${l.label}${l.liuqin}${l.gz}發動沖用神：用神衰而被沖，為「沖散」，事情易散。`); F("合沖", `${l.label}沖散用神`, -1); }
        }
      });
      if (yong.moving && yong.change && he(yong.change.branch, yong.branch)) { notes.push("用神化合：變爻與本爻相合，主事情有著落、有人呼應。"); F("合沖", "用神化合", 0.5); }
    }

    // 世應
    const shiL = L[chart.shi], yingL = L[chart.ying];
    if (sheng(yingL.wx, shiL.wx)) { notes.push("應生世：對方或環境對我有利。"); F("世應", "應生世", 0.5); }
    else if (ke(yingL.wx, shiL.wx)) { notes.push("應克世：對方或環境對我不利，須防阻力。"); F("世應", "應克世", -0.5); }
    else if (sheng(shiL.wx, yingL.wx)) notes.push("世生應：我方付出較多。");
    else if (ke(shiL.wx, yingL.wx)) { notes.push("世克應：我方較能掌控局面。"); F("世應", "世克應", 0.3); }
    else notes.push("世應比和：雙方立場相近。");
    if (shiL.kong) { notes.push("世爻旬空：自身意願不足、心中猶豫，或事情暫時無法著力。"); F("世應", "世爻旬空", -0.5); }
    if (yingL.kong) { notes.push("應爻旬空：對方意向不明或態度消極。"); F("世應", "應爻旬空", -0.3); }

    if (chart.sixChong) { notes.push("本卦為六沖卦：事多散渙、難以長久，近事則速決。"); F("卦象", "六沖卦", -0.5); }
    if (chart.sixHe) { notes.push("本卦為六合卦：事情易於和合成就。"); F("卦象", "六合卦", 0.5); }
    if (chart.bian && chart.bianChong && chart.sixHe) { notes.push("六合變六沖：先合後散，始成終敗。"); F("卦象", "六合變六沖", -1); }
    if (chart.bian && chart.bianHe && chart.sixChong) { notes.push("六沖變六合：先散後聚，先難後易。"); F("卦象", "六沖變六合", 1); }
    if (!chart.hasMove) notes.push("六爻安靜：事情暫無大變動，以用神旺衰與日月為主要依據。");
    if (chart.moving.filter(Boolean).length >= 4) notes.push("動爻甚多：局勢紛亂、變數大，宜以變卦為歸結。");

    result.score = Math.round(s * 10) / 10;
    result.factors = factors;
    result.probability = toProbability(s);
    result.verdict = s >= 2.5 ? "吉" : s >= 1 ? "小吉" : s > -1 ? "平（成敗參半）" : s > -2.5 ? "小凶（阻礙較多）" : "凶";
    result.timing = timing(yong, chart.cal, viaFu);
    result.targets = timingTargets(yong, chart, viaFu);
    result.dates = resolveDates(chart.cal, result.targets);
    result.yongReason = YONG_REASON[yongName] || "";
    return result;
  }

  // 分數換算成機率（邏輯函數）：0 分＝50%，+2.5≈82%，-2.5≈18%；限制在 5%～95%，卦象永遠不給絕對答案
  function toProbability(s) {
    const p = 100 / (1 + Math.exp(-0.6 * s));
    return Math.max(5, Math.min(95, Math.round(p)));
  }

  function timing(y, cal, viaFu) {
    const B = BRANCHES, out = [];
    const chongB = (y.branch + 6) % 12;
    const heB = (13 - y.branch) % 12;
    if (y.kong) out.push(`用神旬空：出旬之後，或逢${B[y.branch]}（填實）、${B[chongB]}（沖空）之日應事。`);
    if (y.yuepo) out.push(`用神月破：出此月後，或逢${B[y.branch]}日填實時應事。`);
    if (y.mu) out.push(`用神入墓：逢沖開墓庫之日應事。`);
    if (viaFu) out.push(`伏神：逢${B[y.branch]}值日，或沖去飛神之日可出。`);
    if (!out.length) {
      if (y.moving) out.push(`用神發動：逢${B[heB]}（合）或${B[y.branch]}（值）之日應事。`);
      else if (y.score > 0) out.push(`用神旺而靜：逢${B[chongB]}日（沖動）或${B[y.branch]}日（值日）應事。`);
      else out.push(`用神衰而靜：待得生扶之時（逢${WX[(y.wx + 4) % 5]}或${WX[y.wx]}旺之日月），或${B[y.branch]}值日應事。`);
    }
    out.push("近事以日論、遠事以月論，僅供參考。");
    return out;
  }

  // 應期目標：哪些地支的日、月（供換算成實際日期）
  function timingTargets(y, chart, viaFu) {
    const t = [], cal = chart.cal;
    const add = (kind, branch, why) => { if (!t.some(x => x.kind === kind && x.branch === branch)) t.push({ kind, branch, why }); };
    const chongB = (y.branch + 6) % 12, heB = (13 - y.branch) % 12;
    if (y.kong) { add("day", y.branch, "填實"); add("day", chongB, "沖空"); add("xun", null, "出旬"); }
    if (y.yuepo) { add("day", y.branch, "填實"); add("nextMonth", null, "出月"); }
    if (y.mu) add("day", (cal.dayBranch + 6) % 12, "沖開墓庫");
    if (viaFu) { add("day", y.branch, "伏神值日"); add("day", (y.fei.branch + 6) % 12, "沖去飛神"); }
    if (!t.length) {
      if (y.moving && he(cal.dayBranch, y.branch)) { add("day", (cal.dayBranch + 6) % 12, "沖開合絆"); add("day", y.branch, "值日"); }
      else if (y.moving) { add("day", heB, "逢合"); add("day", y.branch, "值日"); }
      else if (y.score > 0) { add("day", chongB, "逢沖而動"); add("day", y.branch, "值日"); }
      else { add("day", y.branch, "值日"); add("month", { 0: 3, 1: 6, 2: 4, 3: 9, 4: 0 }[y.wx], "得令之月"); }
    }
    if (y.branch != null && !t.some(x => x.kind === "month")) add("month", y.branch, "值月");
    return t;
  }
  // 把應期地支換算成占卜日之後的國曆日期
  function addDaysStr(date, k) { const [yy, mm, dd] = date.split("-").map(Number); const t = new Date(Date.UTC(yy, mm - 1, dd + k)); return t.toISOString().slice(0, 10); }
  function resolveDates(cal, targets) {
    const out = [];
    const fmt = d => { const [, m, dd] = d.split("-").map(Number); return `${m}/${dd}`; };
    const dayBranchOf = d => calendar(d).dayBranch;
    targets.forEach(tg => {
      if (tg.kind === "day") {
        const list = [];
        for (let k = 1; k <= 60 && list.length < 3; k++) { const d = addDaysStr(cal.date, k); if (dayBranchOf(d) === tg.branch) list.push(d); }
        out.push({ kind: "日", label: `${BRANCHES[tg.branch]}日（${tg.why}）`, dates: list, text: list.map(fmt).join("、") });
      } else if (tg.kind === "xun") {
        const dayGz = calendar(cal.date); const left = 10 - ((STEMS.indexOf(dayGz.day[0])) % 10);
        const d = addDaysStr(cal.date, left);
        out.push({ kind: "日", label: "出旬（旬空結束）", dates: [d], text: fmt(d) + " 起" });
      } else if (tg.kind === "month" || tg.kind === "nextMonth") {
        let prev = cal.monthBranch, found = null;
        for (let k = 1; k <= 400; k++) {
          const d = addDaysStr(cal.date, k), mb = calendar(d).monthBranch;
          if (mb !== prev && (tg.kind === "nextMonth" || mb === tg.branch)) { found = d; break; }
          prev = mb;
        }
        if (found) {
          let end = found;
          for (let k = 1; k <= 32; k++) { const d = addDaysStr(found, k); if (calendar(d).monthBranch !== calendar(found).monthBranch) { end = addDaysStr(d, -1); break; } }
          const mb = calendar(found).monthBranch;
          out.push({ kind: "月", label: `${BRANCHES[mb]}月（${tg.why}）`, dates: [found], text: `${fmt(found)}–${fmt(end)}` });
        }
      }
    });
    return out;
  }

  // 問題品質檢查：時間範圍、一事一問
  function checkQuestion(q) {
    const tips = [];
    const s = String(q || "").trim();
    if (!s) return tips;
    if (s.length < 6) tips.push("問題有點籠統，建議寫出具體的人、事、結果。");
    if (!/(今天|明天|後天|本週|這週|下週|週|月|年|日|天內|前|之內|以內|近期|最近|今年|明年|\d)/.test(s)) tips.push("建議加上時間範圍（例如：三個月內、今年底前），應期與判斷會更準。");
    if (/還是|或是|或者|以及|和.*(會|能|可)/.test(s) || (s.match(/[?？]/g) || []).length > 1) tips.push("一卦只問一件事；有兩個選項時，建議分開各卜一卦（例如「選 A 公司好嗎？」）。");
    if (/怎麼辦|該怎麼|如何/.test(s)) tips.push("卦象擅長回答「會不會、能不能、好不好」，建議改成可判斷結果的問法。");
    return tips;
  }

  // 朱熹《易學啟蒙》變爻占法：決定主要參考的經文
  function readingTexts(chart) {
    const Z = root.ZHOUYI, b = Z[chart.ben.idx], c = chart.bian ? Z[chart.bian.idx] : null;
    const mv = chart.moving.map((m, i) => (m ? i : -1)).filter(i => i >= 0);
    const st = chart.moving.map((m, i) => (m ? -1 : i)).filter(i => i >= 0);
    const L = (h, i, yangBits) => ({ ref: `${h[0]}卦 ${lineLabel(i, yangBits[i])}`, text: h[5 + i] });
    const G = h => ({ ref: `${h[0]}卦 卦辭`, text: h[4] });
    const n = mv.length;
    let rule, main = [], aux = [];
    if (n === 0) { rule = "六爻皆靜：以本卦卦辭為占。"; main = [G(b)]; }
    else if (n === 1) { rule = "一爻動：以本卦動爻爻辭為占。"; main = [L(b, mv[0], chart.bits)]; aux = [G(b)]; }
    else if (n === 2) { rule = "二爻動：以本卦兩動爻爻辭為占，以上爻為主。"; main = [L(b, mv[1], chart.bits)]; aux = [L(b, mv[0], chart.bits)]; }
    else if (n === 3) { rule = "三爻動：以本卦卦辭與之卦卦辭為占，本卦為貞（主）、之卦為悔（後）。"; main = [G(b)]; aux = [G(c)]; }
    else if (n === 4) { rule = "四爻動：以之卦二靜爻爻辭為占，以下爻為主。"; main = [L(c, st[0], chart.chBits)]; aux = [L(c, st[1], chart.chBits)]; }
    else if (n === 5) { rule = "五爻動：以之卦靜爻爻辭為占。"; main = [L(c, st[0], chart.chBits)]; aux = [G(c)]; }
    else if (chart.ben.no <= 2) { rule = `六爻皆動：${b[0]}卦以「${chart.ben.no === 1 ? "用九" : "用六"}」為占。`; main = [{ ref: `${b[0]}卦 ${chart.ben.no === 1 ? "用九" : "用六"}`, text: b[11] }]; aux = [G(c)]; }
    else { rule = "六爻皆動：以之卦卦辭為占。"; main = [G(c)]; aux = [G(b)]; }
    return { rule, main, aux };
  }

  // 梅花易數數字起卦：上卦=a mod 8、下卦=b mod 8、動爻=(a+b[+c]) mod 6
  function fromNumbers(a, b, c) {
    const up = XT_ORDER[a % 8], lo = XT_ORDER[b % 8];
    const mv = ((a + b + (c || 0)) % 6) || 6;
    return fromTrigrams(up, lo, [mv]);
  }
  function fromTrigrams(up, lo, movingPositions) {
    const bits = [...TRI[lo].bits, ...TRI[up].bits];
    return bits.map((b, i) => (movingPositions.includes(i + 1) ? (b ? 9 : 6) : (b ? 7 : 8)));
  }

  root.IChing = {
    STEMS, BRANCHES, WX, TRI, TRI_NAMES, LIUQIN, CATEGORIES, YONG_OPTIONS,
    calendar, cast, analyze, readingTexts, checkQuestion, resolveDates, YONG_REASON, fromNumbers, fromTrigrams, lineLabel, fullName, HEX, PALACE,
  };
})(typeof window !== "undefined" ? window : globalThis);
