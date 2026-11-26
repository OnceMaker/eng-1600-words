"use strict";
const WORDS = window.WORDS || [];
const BY_ID = {};
WORDS.forEach(w => { BY_ID[w.id] = w; });
const LS_KEY = "eng1600_v1";

/* ---------- progress (browser local) ---------- */
function loadState() {
  try {
    const s = JSON.parse(localStorage.getItem(LS_KEY) || "{}");
    return { progress: s.progress || {}, sessions: s.sessions || [] };
  } catch (e) { return { progress: {}, sessions: [] }; }
}
let state = loadState();
function saveState() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {}
}
const DEF_PROG = () => ({ s: 0, fav: false, wrong: false, streak: 0, att: 0, cor: 0, last: 0, lvl: 0, due: 0, lastDay: "", seenDay: "", err: {}, conf: {} });
function prog(id) {
  if (!state.progress[id]) state.progress[id] = DEF_PROG();
  const p = state.progress[id]; const d = DEF_PROG();
  for (const k in d) if (p[k] === undefined) p[k] = d[k];
  return p;
}
function peek(id) { return state.progress[id] ? Object.assign(DEF_PROG(), state.progress[id]) : DEF_PROG(); }
function dayKey(ts) { const d = new Date(ts || Date.now()); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
const SRS_DAYS = [1, 3, 7, 15];
function dueWords() { const now = Date.now(); return WORDS.filter(w => { const p = peek(w.id); return p.s > 0 && p.due && p.due <= now; }).sort((a, b) => ((peek(b.id).wrong ? 1 : 0) - (peek(a.id).wrong ? 1 : 0)) || (peek(a.id).due - peek(b.id).due)); }
function dueLabel(p) { if (!p.due) return ""; const diff = Math.ceil((p.due - Date.now()) / 86400000); if (diff <= 0) return "已到期"; if (diff === 1) return "明天复习"; return diff + "天后复习"; }
const ERR_CATS = { cloze: "语境", en2zh: "词义", zh2en: "词义", listening: "听音", spell: "拼写", listenSpell: "听音", form: "词形" };
function errSummary() { const t = {}; WORDS.forEach(w => { const e = peek(w.id).err || {}; for (const k in e) t[k] = (t[k] || 0) + e[k]; }); return Object.entries(t).sort((a, b) => b[1] - a[1]); }
function exportProgressText() { return JSON.stringify({ app: "eng1600", version: 1, exportedAt: new Date().toISOString(), progress: state.progress, sessions: state.sessions }); }
function importProgressText(text) { const d = JSON.parse(text); if (!d || typeof d.progress !== "object" || d.progress === null || !Array.isArray(d.sessions)) throw new Error("bad format"); state = { progress: d.progress, sessions: d.sessions.slice(0, 50) }; saveState(); }
function counts() {
  let mastered = 0, learning = 0, wrong = 0, fav = 0;
  WORDS.forEach(w => {
    const p = peek(w.id);
    if (p.s === 2) mastered++; else if (p.s === 1) learning++;
    if (p.wrong) wrong++; if (p.fav) fav++;
  });
  return { total: WORDS.length, mastered, learning, unseen: WORDS.length - mastered - learning, wrong, fav };
}

/* ---------- speech ---------- */
let voices = [];
function refreshVoices() { try { voices = window.speechSynthesis.getVoices() || []; } catch (e) { voices = []; } }
if ("speechSynthesis" in window) { refreshVoices(); window.speechSynthesis.onvoiceschanged = refreshVoices; }
function speak(text, lang) {
  if (!("speechSynthesis" in window)) { alert("当前浏览器不支持语音朗读"); return; }
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang; u.rate = 0.88;
    const v = voices.find(x => x.lang && x.lang.toLowerCase().replace("_", "-").startsWith(lang.toLowerCase()));
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  } catch (e) {}
}
let curAudio = null;
function speakWord(w, accent) {
  const text = (accent === "us" && w.us_spelling) ? w.us_spelling : w.speak;
  const lang = accent === "us" ? "en-US" : "en-GB";
  try {
    if (curAudio) curAudio.pause();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    let fellBack = false;
    const fallback = () => { if (!fellBack) { fellBack = true; speak(text, lang); } };
    curAudio = new Audio("audio/" + accent + "/" + String(w.id).padStart(4, "0") + ".mp3");
    curAudio.preload = "auto";
    curAudio.onerror = fallback;
    const p = curAudio.play();
    if (p && p.catch) p.catch(fallback);
  } catch (e) { speak(text, lang); }
}
function preloadWordAudio(w) {
  ["uk", "us", "ex"].forEach(a => { const au = new Audio("audio/" + a + "/" + String(w.id).padStart(4, "0") + ".mp3"); au.preload = "auto"; });
}
function speakExample(w) {
  try {
    if (curAudio) curAudio.pause();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    let fellBack = false;
    const fallback = () => { if (!fellBack) { fellBack = true; speak(w.example_en, "en-GB"); } };
    curAudio = new Audio("audio/ex/" + String(w.id).padStart(4, "0") + ".mp3");
    curAudio.preload = "auto";
    curAudio.onerror = fallback;
    const p = curAudio.play();
    if (p && p.catch) p.catch(fallback);
  } catch (e) { speak(w.example_en, "en-GB"); }
}

/* ---------- helpers ---------- */
const app = document.getElementById("app");
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function shuffle(a) { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; }
function sample(a, n) { return shuffle(a).slice(0, n); }
function senses(w) { return w.meaning.split(/[；;]/).map(s => s.trim()).filter(Boolean); }
function meaningClash(a, b) {
  if (a.meaning_short === b.meaning_short) return true;
  const sa = senses(a);
  return senses(b).some(s => sa.includes(s));
}
function samePOS(a, b) { return a.pos.some(p => b.pos.includes(p)); }
function distractors(target, n, formFn) {
  const pool = WORDS.filter(w => w.id !== target.id && !meaningClash(w, target));
  const same = pool.filter(w => samePOS(w, target));
  const rest = pool.filter(w => !samePOS(w, target));
  const picked = [];
  const used = new Set();
  for (const cand of shuffle(same).concat(shuffle(rest))) {
    if (picked.length >= n) break;
    const val = formFn(cand);
    if (!val || used.has(val)) continue;
    used.add(val); picked.push({ word: cand, value: val });
  }
  return picked;
}
const KIND_FORM = { plural: "复数", past: "过去式", past_participle: "过去分词", third: "第三人称单数", ing: "现在分词", comparative: "比较级", superlative: "最高级" };
function clozeForm(w, kind) {
  if (kind === "base") return w.speak;
  if (kind === "plural_or_third") return (w.word_forms && (w.word_forms["复数"] || w.word_forms["第三人称单数"])) || w.speak + "s";
  const k = KIND_FORM[kind];
  if (k && w.word_forms && w.word_forms[k]) return w.word_forms[k];
  return null;
}
function blankSentence(w) {
  const form = w.answer_form.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp("(?<![A-Za-z])" + form + "(?![A-Za-z])", "i");
  return w.example_en.replace(re, "______");
}
function spellAnswers(w) { const a = [w.speak]; if (w.us_spelling) a.push(w.us_spelling); (w.alts || []).forEach(x => a.push(x)); return a; }
function makeQuestion(w, mode) {
  if (mode === "spell") return { word: w, mode, input: true, prompt: w.meaning_short, answers: spellAnswers(w) };
  if (mode === "listenSpell") return { word: w, mode, input: true, prompt: "", answers: spellAnswers(w) };
  if (mode === "form") return { word: w, mode, input: true, prompt: blankSentence(w), hint: w.example_zh, answers: [w.answer_form] };
  if (mode === "cloze") {
    const kind = w.answer_kind || "base";
    const ds = distractors(w, 3, c => clozeForm(c, kind) || c.speak);
    const options = shuffle([{ value: w.answer_form, ok: true, wordId: w.id }].concat(ds.map(d => ({ value: d.value, ok: false, wordId: d.word.id }))));
    return { word: w, mode, prompt: blankSentence(w), hint: w.example_zh, options };
  }
  if (mode === "en2zh") {
    const ds = distractors(w, 3, c => c.meaning_short);
    const options = shuffle([{ value: w.meaning_short, ok: true, wordId: w.id }].concat(ds.map(d => ({ value: d.value, ok: false, wordId: d.word.id }))));
    return { word: w, mode, prompt: w.word, options };
  }
  if (mode === "zh2en") {
    const ds = distractors(w, 3, c => c.word);
    const options = shuffle([{ value: w.word, ok: true, wordId: w.id }].concat(ds.map(d => ({ value: d.value, ok: false, wordId: d.word.id }))));
    return { word: w, mode, prompt: w.meaning_short, options };
  }
  const ds = distractors(w, 3, c => c.word);
  const options = shuffle([{ value: w.word, ok: true, wordId: w.id }].concat(ds.map(d => ({ value: d.value, ok: false, wordId: d.word.id }))));
  return { word: w, mode, prompt: "", options };
}
function recordAnswer(id, ok, meta) {
  meta = meta || {};
  const p = prog(id);
  const now = Date.now(); const today = dayKey(now);
  p.att++; p.last = now;
  if (ok) {
    p.cor++;
    if (p.lastDay !== today) {
      p.lvl = Math.min(4, (p.lvl || 0) + 1);
      p.lastDay = today;
      p.due = now + SRS_DAYS[p.lvl - 1] * 86400000;
    } else if (p.due && p.due <= now) {
      p.due = now + 86400000;
    }
    p.streak = p.lvl;
    if (p.lvl >= 2) { p.s = 2; p.wrong = false; } else { p.s = 1; }
  } else {
    p.streak = 0;
    p.wrong = true; p.s = 1;
    p.lvl = Math.max(0, (p.lvl || 0) - 1);
    p.due = now;
    const cat = ERR_CATS[meta.mode] || "词义";
    p.err[cat] = (p.err[cat] || 0) + 1;
    if (meta.chosenWordId) p.conf[meta.chosenWordId] = (p.conf[meta.chosenWordId] || 0) + 1;
  }
  saveState();
}
function statusTag(p) {
  let t = "";
  if (p.wrong) t += '<span class="tag wrong">错词</span>';
  if (p.s > 0 && p.due && p.due <= Date.now()) t += '<span class="tag due">待复习</span>';
  if (p.s === 2) t += '<span class="tag mastered">已掌握</span>';
  else if (p.s === 1) t += '<span class="tag learning">学习中</span>';
  if (p.fav) t += '<span class="tag fav">★</span>';
  return t;
}
function updateBadge() {
  const c = counts();
  const b = document.getElementById("wrongBadge");
  b.textContent = c.wrong; b.classList.toggle("hidden", c.wrong === 0);
}
function setNav(view) {
  document.querySelectorAll(".navbtn").forEach(b => b.classList.toggle("active", b.dataset.view === view));
  updateBadge();
}

/* ---------- views ---------- */
let listCtx = { ids: WORDS.map(w => w.id), page: 0 };
function viewHome() {
  setNav("home");
  const c = counts();
  const pct = c.total ? Math.round(c.mastered / c.total * 100) : 0;
  const deg = Math.round(pct * 3.6);
  const nextW = WORDS.find(w => peek(w.id).wrong) || WORDS.find(w => peek(w.id).s === 1) || WORDS.find(w => peek(w.id).s === 0);
  let groupsHtml = "";
  for (let g = 1; g <= 32; g++) {
    const gw = WORDS.filter(w => w.group === g);
    const m = gw.filter(w => peek(w.id).s === 2).length;
    const gp = Math.round(m / gw.length * 100);
    groupsHtml += `<div class="groupcell" data-group="${g}"><div class="gname">第 ${g} 组</div><div class="grange">第 ${gw[0].id}–${gw[gw.length - 1].id} 词 · 已掌握 ${m}/50</div><div class="bar"><i style="width:${gp}%"></i></div></div>`;
  }
  let sessHtml = "";
  if (state.sessions.length) {
    sessHtml = '<div class="card"><h2>最近测验</h2>' + state.sessions.slice(0, 5).map(s => {
      const d = new Date(s.t);
      const modeName = { cloze: "完形填空", en2zh: "英译汉", zh2en: "汉译英", listening: "听音选词", spell: "拼写", listenSpell: "听音拼写", form: "词形填空", mixed: "混合速测" }[s.mode] || s.mode;
      return `<div class="reviewrow">${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")} · ${modeName} · <b>${s.score}/${s.total}</b></div>`;
    }).join("") + "</div>";
  }
  const due = dueWords();
  const todayK = dayKey();
  const newToday = WORDS.filter(w => peek(w.id).seenDay === todayK).length;
  const quizToday = state.sessions.some(x => dayKey(x.t) === todayK);
  const nextNew = WORDS.find(w => peek(w.id).s === 0);
  app.innerHTML = `
  <div class="card"><h2>今日任务</h2>
    <div class="taskrow"><span>${due.length ? "⬜" : "✅"} 复习到期词（${due.length} 个）</span>${due.length ? '<button class="btn small" id="taskReview">开始复习</button>' : ""}</div>
    <div class="taskrow"><span>${newToday >= 20 ? "✅" : "⬜"} 学新词 20 个（已学 ${newToday}）</span>${nextNew ? '<button class="btn small secondary" id="taskNew">学新词</button>' : ""}</div>
    <div class="taskrow"><span>${quizToday ? "✅" : "⬜"} 速测 10 题</span><button class="btn small teal" id="taskQuiz">开始速测</button></div>
  </div>
  <div class="card"><div class="progresswrap">
    <div class="ring" style="background:conic-gradient(var(--teal) ${deg}deg,#f0e4d4 ${deg}deg)"><div class="ring-in"><b>${pct}%</b><span>已掌握</span></div></div>
    <div class="statgrid">
      <div class="stat"><b>${c.total}</b><span>总词数</span></div>
      <div class="stat"><b>${c.mastered}</b><span>已掌握</span></div>
      <div class="stat"><b>${c.learning}</b><span>学习中</span></div>
      <div class="stat"><b>${c.wrong}</b><span>错词</span></div>
    </div></div>
    <div class="btnrow">
      ${nextW ? `<button class="btn" id="continueBtn">继续学习：${esc(nextW.word)}</button>` : ""}
      ${c.wrong ? `<button class="btn secondary" id="reviewBtn">复习错词（${c.wrong}）</button>` : ""}
      <button class="btn teal" id="quizBtn">开始测验</button>
    </div>
  </div>
  <div class="card"><h2>怎么学：学—测—纠—复</h2>
    <div class="methodgrid">
      <div class="methodstep"><b>1 学</b><span>先看卡片正面，猜意思、听发音，再翻面核对释义、词形和例句。</span></div>
      <div class="methodstep"><b>2 测</b><span>英译汉查认读，汉译英查想起，完形填空查语境，听音选词查听力。</span></div>
      <div class="methodstep"><b>3 纠</b><span>答错自动进错词本，不用自己抄错词。</span></div>
      <div class="methodstep"><b>4 复</b><span>错词要跨天答对确认才算掌握；每天先清到期错词，再学新词。</span></div>
    </div>
    <div class="muted" style="margin-top:10px">每天 15 分钟：先复习错词，再学 20–25 个新词，最后做 10 题测验；周末做一轮 20 题综合。学习记录保存在本机浏览器，建议固定用同一台手机或同一个浏览器。</div>
  </div>
  <div class="card"><h2>按组学习（每组 50 词）</h2><div class="groupgrid">${groupsHtml}</div></div>
  ${sessHtml}
  <div class="card"><h2>学习记录备份</h2><div class="muted">记录保存在本机浏览器。换设备前先导出，导入后进度继续。</div>
    <textarea id="backupText" rows="3" placeholder="备份码会显示在这里，也可以把备份码粘贴到这里导入"></textarea>
    <div class="btnrow"><button class="btn ghost small" id="expBtn">导出备份码</button><button class="btn ghost small" id="dlBtn">下载备份文件</button><button class="btn secondary small" id="impBtn">导入记录</button><label class="btn ghost small" for="impFile">选择文件导入</label><input type="file" id="impFile" accept=".json,application/json" class="hidden"></div>
  </div>`;
  const tr = document.getElementById("taskReview");
  if (tr) tr.onclick = () => startQuiz({ mode: "mixed", count: 10, scope: "due" });
  const tn = document.getElementById("taskNew");
  if (tn) tn.onclick = () => openCard(nextNew.id, WORDS.filter(w => peek(w.id).s === 0).map(w => w.id));
  document.getElementById("taskQuiz").onclick = () => startQuiz({ mode: "mixed", count: 10, scope: "all" });
  document.getElementById("expBtn").onclick = async () => { const t = exportProgressText(); document.getElementById("backupText").value = t; try { await navigator.clipboard.writeText(t); alert("备份码已复制"); } catch (e) {} };
  document.getElementById("dlBtn").onclick = () => { const blob = new Blob([exportProgressText()], { type: "application/json" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "eng1600-progress-" + dayKey() + ".json"; a.click(); URL.revokeObjectURL(a.href); };
  function doImport(text) { if (!confirm("导入会覆盖当前学习记录，确定吗？")) return; try { importProgressText(text); alert("导入成功"); viewHome(); } catch (e) { alert("导入失败：备份内容格式不对"); } }
  document.getElementById("impBtn").onclick = () => doImport(document.getElementById("backupText").value);
  document.getElementById("impFile").onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => doImport(String(r.result)); r.readAsText(f); };
  const cb = document.getElementById("continueBtn");
  if (cb) cb.onclick = () => openCard(nextW.id, WORDS.map(w => w.id));
  const rb = document.getElementById("reviewBtn");
  if (rb) rb.onclick = () => viewWrong();
  document.getElementById("quizBtn").onclick = () => viewQuizSetup();
  app.querySelectorAll(".groupcell").forEach(el => {
    el.onclick = () => { viewList({ group: Number(el.dataset.group) }); };
  });
}

function filteredIds(f) {
  return WORDS.filter(w => {
    if (f.group && w.group !== f.group) return false;
    if (f.letter && w.letter !== f.letter) return false;
    const p = peek(w.id);
    if (f.status === "unseen" && p.s !== 0) return false;
    if (f.status === "learning" && p.s !== 1) return false;
    if (f.status === "mastered" && p.s !== 2) return false;
    if (f.status === "wrong" && !p.wrong) return false;
    if (f.status === "fav" && !p.fav) return false;
    if (f.q) {
      const q = f.q.toLowerCase();
      if (!(w.word.toLowerCase().includes(q) || w.speak.toLowerCase().includes(q) || w.meaning.includes(f.q))) return false;
    }
    return true;
  }).map(w => w.id);
}
function viewList(preset) {
  setNav("list");
  const f = Object.assign({ q: "", group: 0, letter: "", status: "" }, preset || {});
  const groupOpts = ['<option value="0">全部组</option>'].concat(Array.from({ length: 32 }, (_, i) => `<option value="${i + 1}" ${f.group === i + 1 ? "selected" : ""}>第 ${i + 1} 组</option>`)).join("");
  const letterOpts = ['<option value="">全部字母</option>'].concat("ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map(L => `<option value="${L}" ${f.letter === L ? "selected" : ""}>${L}</option>`)).join("");
  app.innerHTML = `
  <div class="card">
    <div class="filters">
      <input id="fq" type="search" placeholder="搜索英文或中文，如 apple / 苹果" value="${esc(f.q)}">
      <select id="fgroup">${groupOpts}</select>
      <select id="fletter">${letterOpts}</select>
      <select id="fstatus">
        <option value="">全部状态</option>
        <option value="unseen" ${f.status === "unseen" ? "selected" : ""}>未学</option>
        <option value="learning" ${f.status === "learning" ? "selected" : ""}>学习中</option>
        <option value="mastered" ${f.status === "mastered" ? "selected" : ""}>已掌握</option>
        <option value="wrong" ${f.status === "wrong" ? "selected" : ""}>错词</option>
        <option value="fav" ${f.status === "fav" ? "selected" : ""}>收藏</option>
      </select>
    </div>
    <div class="muted" id="listCount"></div>
    <div id="listRows"></div>
    <div class="pager" id="listPager"></div>
  </div>`;
  const PAGE = 50;
  let page = 0;
  function render() {
    f.q = document.getElementById("fq").value.trim();
    f.group = Number(document.getElementById("fgroup").value);
    f.letter = document.getElementById("fletter").value;
    f.status = document.getElementById("fstatus").value;
    const ids = filteredIds(f);
    listCtx.ids = ids;
    const pages = Math.max(1, Math.ceil(ids.length / PAGE));
    if (page >= pages) page = pages - 1;
    document.getElementById("listCount").textContent = `共 ${ids.length} 个单词`;
    const rows = ids.slice(page * PAGE, page * PAGE + PAGE).map(id => {
      const w = BY_ID[id]; const p = peek(id);
      return `<div class="wordrow" data-id="${id}"><span class="wid">${id}</span><span class="wword">${esc(w.word)}</span><span class="wmean">${esc(w.meaning_short)}</span>${statusTag(p)}</div>`;
    }).join("");
    document.getElementById("listRows").innerHTML = rows || '<div class="empty">没有符合条件的单词</div>';
    document.getElementById("listPager").innerHTML = pages > 1 ? `<button class="btn ghost small" id="pgPrev" ${page === 0 ? "disabled" : ""}>上一页</button><span class="muted">${page + 1} / ${pages}</span><button class="btn ghost small" id="pgNext" ${page >= pages - 1 ? "disabled" : ""}>下一页</button>` : "";
    app.querySelectorAll(".wordrow").forEach(r => { r.onclick = () => openCard(Number(r.dataset.id), ids); });
    const pv = document.getElementById("pgPrev"), nx = document.getElementById("pgNext");
    if (pv) pv.onclick = () => { page--; render(); };
    if (nx) nx.onclick = () => { page++; render(); };
  }
  ["fq", "fgroup", "fletter", "fstatus"].forEach(id => {
    document.getElementById(id).addEventListener("input", () => { page = 0; render(); });
    document.getElementById(id).addEventListener("change", () => { page = 0; render(); });
  });
  render();
}

function openCard(id, ids) {
  setNav("list");
  const w = BY_ID[id];
  const p = prog(id);
  if (p.s === 0) p.s = 1;
  if (!p.seenDay) p.seenDay = dayKey();
  saveState();
  const idx = ids.indexOf(id);
  const forms = Object.entries(w.word_forms || {}).map(([k, v]) => `${k} ${v}`).join("；");
  const extras = [
    w.us_spelling ? `<div><span class="k">美式拼写：</span>${esc(w.us_spelling)}</div>` : "",
    w.full_form ? `<div><span class="k">全称：</span>${esc(w.full_form)}</div>` : "",
    w.forms_note ? `<div><span class="k">变形：</span>${esc(w.forms_note)}</div>` : "",
    forms ? `<div><span class="k">词形变化：</span>${esc(forms)}</div>` : "",
    `<div><span class="k">复习安排：</span>${p.s === 2 ? "已掌握" : "学习中"}${dueLabel(p) ? " · " + dueLabel(p) : ""}</div>`
  ].join("");
  app.innerHTML = `
  <div class="muted" style="margin-bottom:8px">第 ${w.id} 词 · 第 ${w.group} 组 ${idx >= 0 ? `· 本组顺序 ${idx + 1}/${ids.length}` : ""}</div>
  <div class="flipcard" id="flip">
    <div class="flipinner">
      <div class="face front">
        <div class="bigword">${esc(w.word)}</div>
        <div class="phonetic">/${esc(w.phonetic)}/</div>
        <div class="posline">${w.pos.map(x => `<span class="poschip">${esc(x)}</span>`).join("")}</div>
        <div class="speakrow">
          <button class="speakbtn uk" id="spUK">🔊 英音</button>
          <button class="speakbtn us" id="spUS">🔊 美音</button>
        </div>
        <div class="flipnote">先想一想意思，点卡片翻面看答案</div>
      </div>
      <div class="face back">
        <div class="meaning">${esc(w.meaning)}</div>
        <div class="detail">${extras}</div>
        <div class="example">
          <div class="en">${esc(w.example_en)}</div>
          <div class="zh">${esc(w.example_zh)}</div>
          <div class="btnrow"><button class="speakbtn ex" id="spEx">🔊 朗读例句</button></div>
        </div>
        <div class="flipnote" style="text-align:center">点卡片翻回正面</div>
      </div>
    </div>
  </div>
  <div class="cardactions">
    <button class="btn ghost" id="prevBtn" ${idx <= 0 ? "disabled" : ""}>← 上一个</button>
    <button class="btn secondary" id="favBtn">${p.fav ? "★ 已收藏" : "☆ 收藏"}</button>
    <button class="btn teal" id="masterBtn">${p.s === 2 ? "已掌握 ✓" : "标记已掌握"}</button>
    <button class="btn ghost" id="learnBtn">还不熟</button>
    <button class="btn ghost" id="nextBtn" ${idx < 0 || idx >= ids.length - 1 ? "disabled" : ""}>下一个 →</button>
  </div>
  <div class="btnrow" style="justify-content:center"><button class="btn secondary small" id="backList">返回列表</button><button class="btn secondary small" id="quizThis">用这个词测验</button></div>`;
  const flip = document.getElementById("flip");
  flip.onclick = e => { if (!e.target.closest("button")) flip.classList.toggle("flipped"); };
  preloadWordAudio(w);
  document.getElementById("spUK").onclick = () => speakWord(w, "uk");
  document.getElementById("spUS").onclick = () => speakWord(w, "us");
  document.getElementById("spEx").onclick = () => speakExample(w);
  document.getElementById("favBtn").onclick = () => { p.fav = !p.fav; saveState(); openCard(id, ids); };
  document.getElementById("masterBtn").onclick = () => { p.s = 2; p.wrong = false; p.lvl = Math.max(p.lvl || 0, 2); p.streak = p.lvl; p.lastDay = dayKey(); p.due = Date.now() + 3 * 86400000; saveState(); if (idx >= 0 && idx < ids.length - 1) openCard(ids[idx + 1], ids); else openCard(id, ids); };
  document.getElementById("learnBtn").onclick = () => { p.s = 1; p.streak = 0; saveState(); openCard(id, ids); };
  const pv = document.getElementById("prevBtn"), nx = document.getElementById("nextBtn");
  if (pv) pv.onclick = () => openCard(ids[idx - 1], ids);
  if (nx) nx.onclick = () => openCard(ids[idx + 1], ids);
  document.getElementById("backList").onclick = () => viewList();
  document.getElementById("quizThis").onclick = () => startQuiz({ mode: "cloze", count: 10, scope: "group", group: w.group, focusId: id });
  updateBadge();
}

/* ---------- quiz ---------- */
let quiz = null;
function viewQuizSetup() {
  setNav("quiz");
  const c = counts();
  const sel = { mode: "cloze", count: 10, scope: "all", group: 1 };
  app.innerHTML = `
  <div class="card"><h2>开始测验</h2>
    <div class="setuprow"><div class="lbl"><span class="stepnum mode">1</span>题型</div><div class="chiprow" id="modeChips">
      <button class="chip on" data-v="cloze">完形填空</button>
      <button class="chip" data-v="en2zh">英译汉</button>
      <button class="chip" data-v="zh2en">汉译英</button>
      <button class="chip" data-v="listening">听音选词</button>
      <button class="chip" data-v="spell">拼写</button>
      <button class="chip" data-v="listenSpell">听音拼写</button>
      <button class="chip" data-v="form">词形填空</button>
      <button class="chip" data-v="mixed">混合速测</button>
    </div></div>
    <div class="setuprow"><div class="lbl"><span class="stepnum count">2</span>题量</div><div class="chiprow" id="countChips">
      <button class="chip on" data-v="10">10 题</button>
      <button class="chip" data-v="20">20 题</button>
    </div></div>
    <div class="setuprow"><div class="lbl"><span class="stepnum scope">3</span>范围</div><div class="chiprow" id="scopeChips">
      <button class="chip on" data-v="all">全部 1600 词</button>
      <button class="chip" data-v="group">指定组</button>
      <button class="chip" data-v="wrong">错词本（${c.wrong}）</button>
      <button class="chip" data-v="due">到期复习</button>
    </div></div>
    <div class="setuprow hidden" id="groupRow"><div class="lbl">选择组</div>
      <select id="quizGroup" style="padding:9px 10px;border:1.5px solid var(--line);border-radius:10px;font-size:15px">
      ${Array.from({ length: 32 }, (_, i) => `<option value="${i + 1}">第 ${i + 1} 组（第 ${i * 50 + 1}–${i * 50 + 50} 词）</option>`).join("")}
      </select></div>
    <div class="btnrow"><button class="btn startbtn" id="startBtn">开始测验 →</button></div>
    <div class="muted" id="setupNote" style="margin-top:10px"></div>
  </div>`;
  function chips(id, key, numeric) {
    app.querySelectorAll("#" + id + " .chip").forEach(ch => {
      ch.onclick = () => {
        app.querySelectorAll("#" + id + " .chip").forEach(x => x.classList.remove("on"));
        ch.classList.add("on");
        sel[key] = numeric ? Number(ch.dataset.v) : ch.dataset.v;
        document.getElementById("groupRow").classList.toggle("hidden", sel.scope !== "group");
        note();
      };
    });
  }
  function note() {
    const n = document.getElementById("setupNote");
    if (sel.scope === "due" && dueWords().length === 0) n.textContent = "现在没有到期要复习的词。";
    else if (sel.scope === "wrong" && c.wrong === 0) n.textContent = "错词本是空的，先做一轮测验吧。";
    else if (sel.scope === "wrong" && c.wrong < 4) n.textContent = `错词只有 ${c.wrong} 个，将按错词数量出题。`;
    else n.textContent = "";
  }
  chips("modeChips", "mode"); chips("countChips", "count", true); chips("scopeChips", "scope");
  note();
  document.getElementById("startBtn").onclick = () => {
    sel.group = Number(document.getElementById("quizGroup").value);
    if (sel.scope === "wrong" && c.wrong === 0) { alert("错词本是空的"); return; }
    if (sel.scope === "due" && dueWords().length === 0) { alert("现在没有到期要复习的词"); return; }
    startQuiz(sel);
  };
}
function startQuiz(sel) {
  let pool;
  if (sel.scope === "group") pool = WORDS.filter(w => w.group === sel.group);
  else if (sel.scope === "wrong") pool = WORDS.filter(w => peek(w.id).wrong);
  else if (sel.scope === "due") pool = dueWords();
  else pool = WORDS.slice();
  let chosen = sample(pool, Math.min(sel.count, pool.length));
  if (sel.focusId && BY_ID[sel.focusId] && !chosen.some(w => w.id === sel.focusId)) {
    chosen = [BY_ID[sel.focusId]].concat(chosen.slice(0, Math.max(0, sel.count - 1)));
  }
  const mixModes = ["cloze", "en2zh", "zh2en", "listening", "spell", "form"];
  quiz = { mode: sel.mode, qs: chosen.map(w => makeQuestion(w, sel.mode === "mixed" ? mixModes[Math.floor(Math.random() * mixModes.length)] : sel.mode)), i: 0, score: 0, results: [] };
  renderQuestion();
}
function renderQuestion() {
  setNav("quiz");
  const q = quiz.qs[quiz.i];
  const w = q.word;
  let promptHtml = "";
  if (q.mode === "cloze") {
    promptHtml = `<div class="qprompt">${esc(q.prompt).replace("______", '<span class="blank">&nbsp;</span>')}</div>
      <div class="btnrow"><button class="btn ghost small" id="hintBtn">看中文提示</button></div>
      <div class="muted hidden" id="hintText" style="margin-top:8px">${esc(q.hint)}</div>`;
  } else if (q.mode === "en2zh") {
    promptHtml = `<div class="qprompt">${esc(q.prompt)}</div>
      <div class="btnrow"><button class="speakbtn uk" id="qUK">🔊 英音</button><button class="speakbtn us" id="qUS">🔊 美音</button></div>`;
  } else if (q.mode === "zh2en") {
    promptHtml = `<div class="qprompt">${esc(q.prompt)}</div><div class="muted">完整释义：${esc(w.meaning)}</div>`;
  } else if (q.mode === "spell") {
    promptHtml = `<div class="qprompt">${esc(q.prompt)}</div><div class="muted">完整释义：${esc(w.meaning)}。请拼写出英文单词。</div>`;
  } else if (q.mode === "listenSpell") {
    promptHtml = `<div class="qprompt" style="text-align:center">听发音，拼写出你听到的单词</div>
      <div class="btnrow" style="justify-content:center"><button class="speakbtn uk" id="qUK">🔊 英音播放</button><button class="speakbtn us" id="qUS">🔊 美音播放</button></div>`;
  } else if (q.mode === "form") {
    promptHtml = `<div class="qprompt">${esc(q.prompt).replace("______", '<span class="blank">&nbsp;</span>')}</div>
      <div class="muted">用所给词的适当形式填空：<b>${esc(w.speak)}</b>（${esc(w.meaning_short)}）</div>
      <div class="btnrow"><button class="btn ghost small" id="hintBtn">看中文提示</button></div>
      <div class="muted hidden" id="hintText" style="margin-top:8px">${esc(q.hint)}</div>`;
  } else {
    promptHtml = `<div class="qprompt" style="text-align:center">听发音，选出你听到的单词</div>
      <div class="btnrow" style="justify-content:center"><button class="speakbtn uk" id="qUK">🔊 英音播放</button><button class="speakbtn us" id="qUS">🔊 美音播放</button></div>`;
  }
  const inputHtml = '<div class="answerrow"><input id="ansInput" type="text" autocomplete="off" autocapitalize="none" placeholder="输入英文单词"><button class="btn" id="ansSubmit">提交</button></div>';
  const optionsHtml = q.input ? "" : `<div class="options" style="margin-top:16px">${q.options.map((o, i) => `<button class="opt" data-i="${i}">${"ABCD"[i]}. ${esc(o.value)}</button>`).join("")}</div>`;
  app.innerHTML = `
  <div class="card">
    <div class="qmeta"><span>第 ${quiz.i + 1} / ${quiz.qs.length} 题</span><span>已答对 ${quiz.score}</span></div>
    ${promptHtml}
    ${q.input ? inputHtml : optionsHtml}
    <div id="qFeedback"></div>
  </div>`;
  const hb = document.getElementById("hintBtn");
  if (hb) hb.onclick = () => document.getElementById("hintText").classList.toggle("hidden");
  const uk = document.getElementById("qUK"), us = document.getElementById("qUS");
  if (uk) uk.onclick = () => speakWord(w, "uk");
  if (us) us.onclick = () => speakWord(w, "us");
  if (q.mode === "listening" || q.mode === "listenSpell") setTimeout(() => speakWord(w, "uk"), 350);
  app.querySelectorAll(".opt").forEach(btn => {
    btn.onclick = () => answerQuestion(Number(btn.dataset.i));
  });
  const ansSubmit = document.getElementById("ansSubmit");
  if (ansSubmit) {
    ansSubmit.onclick = () => answerInput();
    const inp = document.getElementById("ansInput");
    inp.focus();
    inp.addEventListener("keydown", e => { if (e.key === "Enter") answerInput(); });
  }
}
function normAns(x) { return String(x || "").trim().toLowerCase().replace(/\s+/g, " ").replace(/[。.]$/, ""); }
function answerInput() {
  const q = quiz.qs[quiz.i];
  const val = document.getElementById("ansInput").value;
  const ok = q.answers.some(a => normAns(a) === normAns(val));
  finishAnswer(ok, val, null);
}
function answerQuestion(optIdx) {
  const q = quiz.qs[quiz.i];
  const chosen = q.options[optIdx];
  finishAnswer(!!chosen.ok, chosen.value, chosen.wordId);
}
function finishAnswer(ok, chosenText, chosenWordId) {
  const q = quiz.qs[quiz.i];
  const w = q.word;
  if (ok) quiz.score++;
  recordAnswer(w.id, ok, { mode: q.mode, chosenWordId });
  const correctText = q.input ? q.answers[0] : q.options.find(o => o.ok).value;
  quiz.results.push({ id: w.id, ok, chosen: chosenText, correct: correctText, mode: q.mode });
  if (q.input) {
    document.getElementById("ansInput").disabled = true;
    document.getElementById("ansSubmit").disabled = true;
  } else {
    const optIdx = q.options.findIndex(o => o.value === chosenText && o.wordId === chosenWordId);
    app.querySelectorAll(".opt").forEach((btn, i) => {
      btn.disabled = true;
      if (q.options[i].ok) btn.classList.add("correct");
      else if (i === optIdx) btn.classList.add("wrong");
    });
  }
  const last = quiz.i >= quiz.qs.length - 1;
  let why = "";
  if (!ok) {
    const cat = ERR_CATS[q.mode] || "词义";
    why = `错因：${cat}。`;
    if (chosenWordId && BY_ID[chosenWordId] && chosenWordId !== w.id) {
      const cw = BY_ID[chosenWordId];
      why += `你选的「${esc(cw.word)}」是“${esc(cw.meaning_short)}”，不要和「${esc(w.word)}」（${esc(w.meaning_short)}）混淆。`;
    } else if (q.input) {
      why += `你写的是「${esc(chosenText || "（空）")}」，正确是「${esc(correctText)}」。`;
    }
  }
  document.getElementById("qFeedback").innerHTML = `
    <div class="feedback ${ok ? "ok" : "no"}">
      ${ok ? "✅ 答对了！" : `❌ 答错了，正确答案是 <b>${esc(correctText)}</b>，这个词已加入错词本。`}
      ${why ? `<div style="margin-top:6px">${why}</div>` : ""}
      <div style="margin-top:6px"><b>${esc(w.word)}</b> /${esc(w.phonetic)}/ ${w.pos.map(esc).join(" ")} ${esc(w.meaning)}</div>
      <div style="margin-top:4px">${esc(w.example_en)}<br><span class="muted">${esc(w.example_zh)}</span></div>
    </div>
    <div class="btnrow"><button class="btn" id="nextQ">${last ? "看结果" : "下一题"}</button>
    <button class="btn secondary" id="seeCard">看单词卡片</button></div>`;
  document.getElementById("nextQ").onclick = () => { if (last) finishQuiz(); else { quiz.i++; renderQuestion(); } };
  document.getElementById("seeCard").onclick = () => openCard(w.id, WORDS.map(x => x.id));
  updateBadge();
}
function finishQuiz() {
  const errB = {};
  quiz.results.filter(r => !r.ok).forEach(r => { const c = ERR_CATS[r.mode] || "词义"; errB[c] = (errB[c] || 0) + 1; });
  const errLine = Object.keys(errB).length ? "本轮错因：" + Object.entries(errB).map(x => x[0] + " " + x[1] + "次").join(" · ") : "";
  state.sessions.unshift({ t: Date.now(), mode: quiz.mode, score: quiz.score, total: quiz.qs.length, err: errB });
  state.sessions = state.sessions.slice(0, 50);
  saveState();
  const modeName = { cloze: "完形填空", en2zh: "英译汉", zh2en: "汉译英", listening: "听音选词", spell: "拼写", listenSpell: "听音拼写", form: "词形填空", mixed: "混合速测" }[quiz.mode];
  app.innerHTML = `
  <div class="card">
    <h2 style="text-align:center">${modeName} · 本轮结果</h2>
    <div class="scorebig">${quiz.score} / ${quiz.qs.length}</div>
    <div class="muted" style="text-align:center;margin-top:6px">成绩已保存，答错的词已进入错词本</div>
    ${errLine ? `<div class="muted" style="text-align:center;margin-top:4px">${errLine}</div>` : ""}
    <div class="btnrow" style="justify-content:center">
      <button class="btn" id="againBtn">再来一轮</button>
      <button class="btn secondary" id="wrongBtn">看错词本</button>
      <button class="btn ghost" id="homeBtn">回首页</button>
    </div>
  </div>
  <div class="card"><h2>逐题回顾</h2>
    ${quiz.results.map((r, i) => {
      const w = BY_ID[r.id];
      return `<div class="reviewrow">${r.ok ? "✅" : "❌"} <span class="rw">${esc(w.word)}</span> ${esc(w.meaning_short)}${r.ok ? "" : ` · 你选了「${esc(r.chosen)}」，正确是「${esc(r.correct)}」`} <button class="btn ghost small" data-card="${r.id}">卡片</button></div>`;
    }).join("")}
  </div>`;
  document.getElementById("againBtn").onclick = () => viewQuizSetup();
  document.getElementById("wrongBtn").onclick = () => viewWrong();
  document.getElementById("homeBtn").onclick = () => viewHome();
  app.querySelectorAll("[data-card]").forEach(b => { b.onclick = () => openCard(Number(b.dataset.card), WORDS.map(x => x.id)); });
  updateBadge();
}
function viewWrong() {
  setNav("wrong");
  const wrongs = WORDS.filter(w => peek(w.id).wrong).sort((a, b) => (peek(a.id).due - peek(b.id).due) || (peek(b.id).last - peek(a.id).last));
  if (!wrongs.length) {
    app.innerHTML = '<div class="card"><div class="empty">🎉 错词本是空的，继续保持！</div><div class="btnrow" style="justify-content:center"><button class="btn" id="goQuiz">去测验</button></div></div>';
    document.getElementById("goQuiz").onclick = () => viewQuizSetup();
    return;
  }
  app.innerHTML = `
  <div class="card"><h2>错词本（${wrongs.length} 个）</h2>
    <div class="muted">跨天答对确认后自动移出错词本并标记已掌握。${errSummary().length ? "最常错：" + errSummary().slice(0, 3).map(x => x[0] + " " + x[1] + "次").join(" · ") : ""}</div>
    <div class="btnrow"><button class="btn" id="wrongQuiz">用错词测验</button>${dueWords().length ? '<button class="btn teal" id="dueQuiz">到期复习（' + dueWords().length + '）</button>' : ""}</div>
    <div style="margin-top:10px">${wrongs.map(w => `<div class="wordrow" data-id="${w.id}"><span class="wid">${w.id}</span><span class="wword">${esc(w.word)}</span><span class="wmean">${esc(w.meaning_short)}</span>${statusTag(peek(w.id))}</div>`).join("")}</div>
  </div>`;
  document.getElementById("wrongQuiz").onclick = () => startQuiz({ mode: "mixed", count: 10, scope: "wrong" });
  const dq = document.getElementById("dueQuiz");
  if (dq) dq.onclick = () => startQuiz({ mode: "mixed", count: 10, scope: "due" });
  app.querySelectorAll(".wordrow").forEach(r => { r.onclick = () => openCard(Number(r.dataset.id), wrongs.map(w => w.id)); });
}

/* ---------- init ---------- */
document.querySelectorAll(".navbtn").forEach(b => {
  b.onclick = () => {
    const v = b.dataset.view;
    if (v === "home") viewHome(); else if (v === "list") viewList(); else if (v === "quiz") viewQuizSetup(); else viewWrong();
  };
});
document.getElementById("brandBtn").onclick = () => viewHome();
viewHome();
