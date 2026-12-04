#!/usr/bin/env node
// Claude Wrap: reads your local Claude Code logs and builds a Wrapped-style story page.
// Everything runs on your machine. Nothing is uploaded anywhere.
"use strict";
const fs = require("fs");
const path = require("path");
const os = require("os");
const readline = require("readline");
const zlib = require("zlib");
const { spawn } = require("child_process");

// ---------- options ----------
const argv = process.argv.slice(2);
const has = f => argv.includes(f);
const val = f => { const i = argv.indexOf(f); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : null; };
if (has("--help") || has("-h")) {
  console.log(`Claude Wrap

  node wrap.js [options]

  --anon               no project names anywhere in the output
  --since YYYY-MM-DD   only count activity from this date
  --out FILE           where to write the page (default: wrap.html)
  --no-open            don't open the browser when done
  --name NAME          put your name or @handle on the share card
  --dir PATH           read logs from somewhere other than ~/.claude/projects
  --roast LEVEL        mild | unhinged (default) | feral
  --apology            add a slide: your apology letter to Claude
  --hr-report          add a slide: the HR complaint Claude filed against you
  --invoice            add a slide: the invoice Claude would send you
  --touch-grass        add a slide: your Claude hours, converted into a life
  --no-mercy           feral roast + every extra slide
  --share              also print a link anyone can open to watch your Wrap
  --demo               build from made-up demo data instead of your logs
`);
  process.exit(0);
}
const noMercy = has("--no-mercy");
const tone = noMercy ? "feral" : (val("--roast") || "unhinged").toLowerCase();
if (!["mild", "unhinged", "feral"].includes(tone)) { console.error(`--roast must be mild, unhinged or feral (got "${tone}")`); process.exit(1); }
const opts = {
  anon: has("--anon"),
  since: val("--since"),
  out: path.resolve(val("--out") || "wrap.html"),
  open: !has("--no-open"),
  name: val("--name") || "",
  dir: val("--dir") || path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "projects"),
  tone,
  extras: {
    apology: noMercy || has("--apology"),
    hr: noMercy || has("--hr-report"),
    invoice: noMercy || has("--invoice"),
    grass: noMercy || has("--touch-grass"),
  },
  demo: has("--demo"),
  share: has("--share"),
  site: has("--site"), // internal: builds the hosted page (demo by default, reads share links)
};
// the hosted page that share links open
const SITE_URL = process.env.WRAP_SITE || "https://claude-wrap.vercel.app";
const sinceMs = opts.since ? Date.parse(opts.since + "T00:00:00") : 0;
if (opts.since && Number.isNaN(sinceMs)) { console.error(`--since needs a date like 2026-01-01 (got "${opts.since}")`); process.exit(1); }

// ---------- reading the logs ----------
// only words worth roasting: plain ones like "no", "ok" or "just" would win every time and say nothing
const TRACK = ["u", "fix", "now", "asap", "why", "broken", "still", "again", "continue", "pls", "bro", "wtf", "lol", "bruh", "urgent", "hurry", "wrong", "not working"];
const POLITE = ["please", "pls", "plz"];
// no "ty": it is also a word in other languages (Albanian "you"), which inflates the count
const THANKS = ["thanks", "thank you", "thx", "cheers"];
const URGENT = ["asap", "now", "fix", "urgent", "quick", "hurry"];
const wordRe = w => new RegExp("(^|[^a-z])" + w.replace(/ /g, "\\s+") + "(?=[^a-z]|$)", "g");
const RE = Object.fromEntries([...new Set([...TRACK, ...POLITE, ...THANKS, ...URGENT])].map(w => [w, wordRe(w)]));

function walk(d, acc = []) {
  let entries = [];
  try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return acc; }
  for (const e of entries) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (e.name.endsWith(".jsonl")) acc.push(p);
  }
  return acc;
}

const projName = cwd => {
  if (!cwd) return "unknown";
  const clean = cwd.replace(/[\\/]+$/, "");
  if (clean.toLowerCase() === os.homedir().toLowerCase()) return "~ (home folder)";
  return path.basename(clean.replace(/\\/g, "/")) || "unknown";
};

function humanText(o) {
  if (o.isMeta || o.isSidechain) return null;
  if (o.origin && o.origin.kind && o.origin.kind !== "human") return null;
  const c = o.message && o.message.content;
  let t = null;
  if (typeof c === "string") t = c;
  else if (Array.isArray(c)) {
    if (c.some(x => x.type === "tool_result")) return null;
    t = c.filter(x => x.type === "text").map(x => x.text).join("\n");
  }
  if (!t) return null;
  if (t.startsWith("[Request interrupted")) return { interrupt: true };
  if (/^<(local-command|command-|system-reminder|task-notification|bash-)/.test(t.trim())) {
    const m = t.match(/<command-name>\/?([^<]+)<\/command-name>/);
    return m ? { text: "/" + m[1].trim(), command: true } : null;
  }
  t = t.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, "").replace(/<ide_[a-z_]+>[\s\S]*?<\/ide_[a-z_]+>/g, "").trim();
  return t ? { text: t } : null;
}

async function collect() {
  const files = walk(opts.dir);
  if (!files.length) {
    console.error(`No Claude Code logs found in ${opts.dir}\nUse Claude Code for a bit first (or point --dir at your logs, or try --demo).`);
    process.exit(1);
  }
  const S = {
    prompts: 0, chars: 0, longest: 0, interrupts: 0, questions: 0, oneWord: 0, late: 0,
    tok: { in: 0, out: 0, cacheR: 0, cacheW: 0, think: 0 },
    models: {}, tools: {}, days: {}, hours: Array(24).fill(0), weekdays: Array(7).fill(0), months: {},
    projects: {}, counts: {}, short: {}, exts: {}, files: new Set(), cd: 0, subagent: 0,
    sessions: {}, buckets: new Set(), first: null, last: null,
  };
  const seenMsg = new Set(), seenUuid = new Set();
  let done = 0;
  for (const f of files) {
    const rl = readline.createInterface({ input: fs.createReadStream(f, { encoding: "utf8" }), crlfDelay: Infinity });
    for await (const line of rl) {
      if (line.length < 20) continue;
      if (line.indexOf('"type":"user"') < 0 && line.indexOf('"type":"assistant"') < 0) continue;
      if (/^\{"type":"(api-request|file-history|data-flow)/.test(line)) continue;
      let o; try { o = JSON.parse(line); } catch { continue; }
      if (o.type !== "user" && o.type !== "assistant") continue;
      if (o.uuid) { if (seenUuid.has(o.uuid)) continue; seenUuid.add(o.uuid); }
      const ts = o.timestamp ? Date.parse(o.timestamp) : NaN;
      if (Number.isNaN(ts) || ts < sinceMs) continue;
      if (!o.isSidechain) S.buckets.add(Math.floor(ts / 9e5));
      if (o.sessionId) {
        const s = S.sessions[o.sessionId] || (S.sessions[o.sessionId] = { a: ts, b: ts, p: projName(o.cwd), n: 0 });
        if (ts < s.a) s.a = ts; if (ts > s.b) s.b = ts;
      }
      if (o.type === "assistant") {
        const m = o.message || {};
        if (o.isSidechain) S.subagent++;
        if (m.id && !seenMsg.has(m.id)) {
          seenMsg.add(m.id);
          const u = m.usage || {};
          S.tok.in += u.input_tokens || 0; S.tok.out += u.output_tokens || 0;
          S.tok.cacheR += u.cache_read_input_tokens || 0; S.tok.cacheW += u.cache_creation_input_tokens || 0;
          S.tok.think += (u.output_tokens_details && u.output_tokens_details.thinking_tokens) || 0;
          if (m.model && m.model !== "<synthetic>") S.models[m.model] = (S.models[m.model] || 0) + 1;
        }
        if (Array.isArray(m.content)) for (const b of m.content) {
          if (b.type !== "tool_use") continue;
          const n = b.name || "";
          S.tools[n] = (S.tools[n] || 0) + 1;
          const inp = b.input || {};
          if ((n === "Bash" || n === "PowerShell") && typeof inp.command === "string" && /^\s*(cd|set-location|pushd)\b/i.test(inp.command)) S.cd++;
          if (["Edit", "Write", "MultiEdit"].includes(n) && typeof inp.file_path === "string") {
            S.files.add(inp.file_path.toLowerCase());
            const ext = path.extname(inp.file_path).toLowerCase();
            if (ext) S.exts[ext] = (S.exts[ext] || 0) + 1;
          }
        }
        continue;
      }
      const h = humanText(o);
      if (!h) continue;
      if (h.interrupt) { S.interrupts++; continue; }
      const t = h.text, d = new Date(ts);
      S.prompts++; S.chars += t.length;
      if (!S.first || ts < S.first) S.first = ts;
      if (!S.last || ts > S.last) S.last = ts;
      if (o.sessionId && S.sessions[o.sessionId]) S.sessions[o.sessionId].n++;
      const day = d.toLocaleDateString("en-CA");
      S.days[day] = (S.days[day] || 0) + 1;
      S.months[day.slice(0, 7)] = (S.months[day.slice(0, 7)] || 0) + 1;
      S.hours[d.getHours()]++; S.weekdays[d.getDay()]++;
      if (d.getHours() < 5) S.late++;
      const p = projName(o.cwd); S.projects[p] = (S.projects[p] || 0) + 1;
      if (t.length > S.longest) S.longest = t.length;
      if (t.includes("?")) S.questions++;
      if (h.command) continue;
      const low = t.toLowerCase();
      if (low.split(/\s+/).length <= 2) S.oneWord++;
      // short one-liners only, and nothing that looks like a path, number, link or email
      if (t.length <= 16 && !/[\d@:/\\.<>{}=]/.test(t)) S.short[low] = (S.short[low] || 0) + 1;
      for (const w in RE) { RE[w].lastIndex = 0; const k = (low.match(RE[w]) || []).length; if (k) S.counts[w] = (S.counts[w] || 0) + k; }
    }
    if (++done % 25 === 0 || done === files.length) process.stdout.write(`\rReading your sins... ${done}/${files.length} log files`);
  }
  process.stdout.write("\n");
  if (!S.prompts) { console.error("Found logs, but no prompts in them" + (opts.since ? " since " + opts.since : "") + "."); process.exit(1); }
  return S;
}

// ---------- turning raw counts into the page's data ----------
const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function shape(S) {
  const dayKeys = Object.keys(S.days).sort();
  let streak = 0, run = 0, prev = null;
  for (const k of dayKeys) { const t = Date.parse(k + "T12:00:00"); run = prev && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; streak = Math.max(streak, run); prev = t; }
  const monthKeys = Object.keys(S.months).sort().slice(-12);
  const multiYear = new Set(monthKeys.map(k => k.slice(0, 4))).size > 1 && monthKeys.length > 11;
  const sess = Object.values(S.sessions).filter(s => s.n > 0);
  const longS = sess.filter(s => s.n >= 3).sort((a, b) => (b.b - b.a) - (a.b - a.a))[0] || sess.sort((a, b) => b.n - a.n)[0];
  const sumTools = re => Object.entries(S.tools).filter(([k]) => re.test(k)).reduce((a, [, v]) => a + v, 0);
  const tools = [
    ["Browser clicks & reads", sumTools(/browser|chrome|playwright|puppeteer|computer/i)],
    ["Terminal commands", sumTools(/^(Bash|PowerShell)$/)],
    ["Files read", sumTools(/^Read$/)],
    ["Edits made", sumTools(/^(Edit|MultiEdit|Write|NotebookEdit)$/)],
    ["Web pages fetched", sumTools(/^WebFetch$/)],
    ["Web searches", sumTools(/^WebSearch$/)],
  ].filter(r => r[1] > 0).sort((a, b) => b[1] - a[1]);
  const c = w => S.counts[w] || 0;
  const words = top(Object.fromEntries(TRACK.map(w => [w, c(w)]).filter(([w, v]) => v > 0 && w !== "pls")), 7);
  let projects = top(S.projects, 6);
  if (opts.anon) projects = projects.map((p, i) => ["Project " + "ABCDEF"[i], p[1]]);
  const first = new Date(S.first), last = new Date(S.last);
  return {
    meta: { from: first.toLocaleDateString("en-CA"), to: last.toLocaleDateString("en-CA"), name: opts.name, anon: opts.anon, tone: opts.tone, extras: opts.extras, demo: false },
    days: Math.max(1, Math.round((last - first) / 864e5) + 1), active: dayKeys.length, sessions: sess.length,
    prompts: S.prompts, avgPrompt: Math.round(S.chars / S.prompts), longest: S.longest, interrupts: S.interrupts,
    questions: S.questions, oneWord: S.oneWord, late: S.late,
    months: monthKeys.map(k => [MON[+k.slice(5) - 1] + (multiYear ? " " + k.slice(2, 4) : ""), S.months[k]]),
    tok: S.tok,
    words, please: POLITE.reduce((a, w) => a + c(w), 0), thanks: THANKS.reduce((a, w) => a + c(w), 0),
    urgent: URGENT.reduce((a, w) => a + c(w), 0),
    short: top(S.short, 6),
    projects, projectCount: Object.keys(S.projects).length,
    hours: S.hours, weekdays: S.weekdays,
    tools, toolCalls: Object.values(S.tools).reduce((a, b) => a + b, 0), cdCount: S.cd, files: S.files.size,
    topExt: (top(S.exts, 1)[0] || [""])[0],
    models: top(S.models, 5), subagent: S.subagent,
    longSession: longS ? { p: opts.anon ? "Project ?" : longS.p, n: longS.n, days: Math.max(1, Math.ceil((longS.b - longS.a) / 864e5)) } : { p: "", n: 0, days: 1 },
    streak, topDay: top(S.days, 1)[0],
    hoursSpent: Math.round(S.buckets.size / 4),
  };
}

// ---------- building the page ----------
function build(D, out, { site = false } = {}) {
  const dir = __dirname;
  const read = f => fs.readFileSync(path.join(dir, f), "utf8");
  const json = x => JSON.stringify(x).replace(/</g, "\\u003c");
  const html = read("template.html")
    .replace("/*__FONTS__*/", () => read("vendor/fonts.css"))
    .replace("/*__H2I__*/", () => read("vendor/html-to-image.js").replace(/\/\/# sourceMappingURL.*$/m, ""))
    .replace("/*__SITE__*/", () => SITE_URL)
    .replace("/*__DATA__*/null", () => (site ? "null" : json(D)))
    .replace("/*__DEMO__*/null", () => (site ? json(D) : "null"));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
}

// share links carry the stats (never the project names) compressed after the #, so no server ever sees them
function shareLink(D) {
  const x = JSON.parse(JSON.stringify(D));
  if (!x.meta.demo) {
    x.projects = x.projects.map((p, i) => ["Project " + "ABCDEF"[i], p[1]]);
    x.longSession.p = "";
    x.meta = { ...x.meta, anon: true, shared: true };
  }
  return SITE_URL.replace(/\/$/, "") + "/#w=" + zlib.deflateRawSync(Buffer.from(JSON.stringify(x))).toString("base64url");
}

function openFile(f) {
  const cmd = process.platform === "win32" ? ["cmd", ["/c", "start", "", f]] : process.platform === "darwin" ? ["open", [f]] : ["xdg-open", [f]];
  try { spawn(cmd[0], cmd[1], { stdio: "ignore", detached: true }).unref(); } catch { /* fine, the path is printed below */ }
}

(async () => {
  if (opts.site) {
    const demo = JSON.parse(fs.readFileSync(path.join(__dirname, "demo.json"), "utf8"));
    demo.meta = { ...demo.meta, tone: "unhinged", extras: { apology: true, hr: true, invoice: true, grass: true }, demo: true };
    const out = path.join(__dirname, "site", "index.html");
    build(demo, out, { site: true });
    console.log("Built the hosted page: " + out);
    return;
  }
  let D;
  if (opts.demo) {
    D = JSON.parse(fs.readFileSync(path.join(__dirname, "demo.json"), "utf8"));
    D.meta = { ...D.meta, name: opts.name || D.meta.name, anon: opts.anon, tone: opts.tone, extras: opts.extras, demo: true };
    if (opts.anon) D.projects = D.projects.map((p, i) => ["Project " + "ABCDEF"[i], p[1]]);
  } else {
    D = shape(await collect());
  }
  build(D, opts.out);
  console.log(`\nDone. ${D.prompts.toLocaleString("en-US")} prompts processed. Claude would like a word.\n${opts.out}`);
  if (opts.share) {
    if (!SITE_URL) console.log("\nShare links aren't set up in this copy yet.");
    else console.log(`\nShare link (${D.meta.demo ? "demo data" : "project names hidden"}, nothing is stored anywhere):\n${shareLink(D)}`);
  }
  if (opts.open) openFile(opts.out);
})().catch(e => { console.error("Something broke:", e.message); process.exit(1); });
