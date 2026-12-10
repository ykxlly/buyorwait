'use strict';
/* TabTriage. Paste a list of open tabs, get a grouped task list.
   No LLM API: grouping is keyword/domain matching, and a deadline is
   shown only when the date text appears in the tab title (see
   reviewDeadline). Everything runs in the browser.
   Read top to bottom: parse, dedupe, classify, deadlines, triage, UI. */

/* ---------------- sample data: one student's deadline night, 47 tabs -------- */
const SAMPLE_TABS = [
'Taskforge — Submit your project by Dec 10, 2026 5:00 PM EST | https://taskforge.devpost.com/submissions/new',
'Taskforge rules — eligibility and judging | https://taskforge.devpost.com/rules',
'Taskforge submission form (duplicate tab) | https://taskforge.devpost.com/submissions/new?utm_source=newsletter&utm_medium=email',
'How to record a 2 minute demo video — YouTube | https://www.youtube.com/watch?v=demo123',
'Web Speech API — MDN Web Docs | https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API',
'SpeechSynthesis.speak() — MDN | https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/speak',
'ARIA live regions — MDN | https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/ARIA_Live_Regions',
'WCAG 2.2 quick reference | https://www.w3.org/WAI/WCAG22/quickref/',
'Vercel deployment docs | https://vercel.com/docs/deployments/overview',
'Vercel docs (opened again) | https://www.vercel.com/docs/deployments/overview/#production',
'GitHub — tab-triage repository issues | https://github.com/example/tab-triage/issues',
'Linear algebra final test — Dec 18, 2026 — university LMS | https://lms.example-university.ac.jp/courses/math/final',
'Linear algebra lecture 11 slides (PDF) | https://lms.example-university.ac.jp/courses/math/lecture11.pdf',
'Matrix transformations — Khan Academy | https://www.khanacademy.org/math/linear-algebra/matrix-transformations',
'Eigenvalues explained — YouTube | https://www.youtube.com/watch?v=eigen456',
'Statistics assignment 4 — due 2026-12-14 — LMS | https://lms.example-university.ac.jp/courses/stats/assignment4',
'Statistics assignment 4 (same page, tracking link) | https://lms.example-university.ac.jp/courses/stats/assignment4?fbclid=abc123',
'p-values and confidence intervals — reading | https://en.wikipedia.org/wiki/P-value',
'Python pandas documentation | https://pandas.pydata.org/docs/',
'Reply: group project meeting time — Gmail thread | https://mail.google.com/mail/u/0/#inbox/thread-group-project',
'Urgent: reply to professor before the deadline — Gmail draft | https://mail.google.com/mail/u/0/#drafts/extension',
'Slack — #team-general unread messages | https://app.slack.com/client/T000/C-general',
'Discord — hackathon announcements channel | https://discord.com/channels/000/announcements',
'Calendar — December 2026 | https://calendar.google.com/calendar/u/0/r/month',
'Train timetable — Suita to Kyoto, Dec 19 | https://www.jorudan.co.jp/norikae/cgi-bin/norikae.cgi?from=suita',
'Hotel booking — Kyoto, check-in Dec 19, 2026 | https://www.booking.com/hotel/jp/example-kyoto.html',
'Flight search — Osaka to Tokyo | https://www.google.com/travel/flights?q=osaka+to+tokyo',
'Weather forecast — Osaka this week | https://www.jma.go.jp/bosai/forecast/',
'Research paper: attention and task switching (PDF) | https://arxiv.org/abs/2401.00001',
'Paper: cognitive load in dense dashboards | https://dl.acm.org/doi/10.1145/example',
'Google Scholar search — tab overload productivity | https://scholar.google.com/scholar?q=tab+overload+productivity',
'How many tabs is too many? — blog post | https://example-blog.com/tab-overload',
'Notion — hackathon notes and checklist | https://www.notion.so/hackathon-notes',
'Google Docs — pitch script draft | https://docs.google.com/document/d/example-pitch/edit',
'Google Docs — pitch script draft (second copy) | https://docs.google.com/document/d/example-pitch/edit?usp=sharing',
'Figma — TabTriage wireframe | https://www.figma.com/file/example-tabtriage',
'Canva — presentation thumbnail | https://www.canva.com/design/example-thumbnail',
'Amazon — USB-C hub product page | https://www.amazon.co.jp/dp/B000EXAMPLE',
'Shopping cart — stationery store | https://example-store.jp/cart',
'Bank account login | https://www.example-bank.co.jp/login',
'News — top stories today | https://www3.nhk.or.jp/news/',
'News article — AI tools for students | https://example-news.com/ai-tools-students',
'Reddit — r/productivity discussion on tab hoarding | https://www.reddit.com/r/productivity/comments/example',
'Stack Overflow — normalize URL in JavaScript | https://stackoverflow.com/questions/000/normalize-url',
'MDN — URL API reference | https://developer.mozilla.org/en-US/docs/Web/API/URL',
'Untitled document | https://docs.google.com/document/d/untitled-draft/edit',
'Application form — submit before the deadline | https://example.org/apply/form',
];

/* ---------------- parsing --------------------------------------------------- */
const URL_RE = /https?:\/\/[^\s<>"')\]]+/i;
function parseTabs(text) {
  const tabs = []; const skipped = [];
  const trimmed = (text || '').trim();
  if (!trimmed) return { tabs, skipped };
  // JSON session export: [{title,url}, ...] or {tabs:[...]}
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const data = JSON.parse(trimmed);
      const arr = Array.isArray(data) ? data : (data.tabs || data.windows?.flatMap(w => w.tabs || []) || []);
      for (const item of arr) {
        const url = item.url || item.href || '';
        if (url) tabs.push({ title: (item.title || url).trim(), url: url.trim() });
      }
      if (tabs.length) return { tabs, skipped };
    } catch (e) { /* fall through to line parsing */ }
  }
  for (const rawLine of trimmed.split(/\r?\n/)) {
    const line = rawLine.trim().replace(/^[-*•\d.)\s]+/, '');
    if (!line) continue;
    const md = line.match(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/);
    if (md) { tabs.push({ title: md[1].trim(), url: md[2].trim() }); continue; }
    const m = line.match(URL_RE);
    if (!m) { skipped.push(rawLine.trim()); continue; }
    const url = m[0].replace(/[.,;]+$/, '');
    let title = line.replace(m[0], '').replace(/[\s|–—\-:：\t]+$/g, '').replace(/^[\s|–—\-:：\t]+/g, '').trim();
    if (!title) { try { title = new URL(url).hostname; } catch (e) { title = url; } }
    tabs.push({ title, url });
  }
  return { tabs, skipped };
}

/* ---------------- URL normalization + dedup --------------------------------- */
const TRACKING = /^(utm_|fbclid$|gclid$|dclid$|msclkid$|ref$|ref_src$|usp$|si$|feature$|igshid$|mc_cid$|mc_eid$|_ga$)/i;
function normalizeUrl(raw) {
  try {
    const u = new URL(raw.trim());
    u.protocol = 'https:';
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, '');
    if ((u.port === '80') || (u.port === '443')) u.port = '';
    if (!u.hash.includes('/')) u.hash = ''; // keep SPA route hashes, drop plain anchors
    let path = u.pathname.replace(/\/index\.(html?|php)$/i, '/').replace(/\/{2,}/g, '/');
    if (path.length > 1) path = path.replace(/\/+$/, '');
    u.pathname = path;
    const params = [...u.searchParams.entries()].filter(([k]) => !TRACKING.test(k));
    params.sort((a, b) => a[0].localeCompare(b[0]));
    u.search = params.length ? '?' + new URLSearchParams(params).toString() : '';
    return u.toString().replace(/\/$/, '');
  } catch (e) { return raw.trim().toLowerCase(); }
}
function dedupe(tabs) {
  const seen = new Map(); const unique = []; const duplicates = [];
  for (const tab of tabs) {
    const key = normalizeUrl(tab.url);
    if (seen.has(key)) duplicates.push({ ...tab, duplicateOf: seen.get(key).title, normalized: key });
    else { const t = { ...tab, normalized: key }; seen.set(key, t); unique.push(t); }
  }
  return { unique, duplicates };
}

/* ---------------- clusters (keyword + domain classification) ---------------- */
const CLUSTERS = [
  { id:'submit', name:'Submit & apply', verb:'Submit', kw:['submit','submission','apply','application','devpost','entry','register','締切','提出','応募','申し込'], domains:['devpost.com','forms.gle'] },
  { id:'reply', name:'Reply & communicate', verb:'Reply to', kw:['reply','inbox','unread','message','thread','draft','返信','メール'], domains:['mail.google.com','app.slack.com','discord.com','outlook'] },
  { id:'study', name:'Coursework & study', verb:'Study / finish', kw:['lecture','assignment','final test','exam','quiz','course','lms','homework','syllabus','授業','課題','試験','テスト'], domains:['lms.','khanacademy.org','coursera.org','edx.org'] },
  { id:'research', name:'Read & research', verb:'Read & cite', kw:['paper','research','arxiv','doi','scholar','journal','study on','論文','研究'], domains:['arxiv.org','scholar.google.com','dl.acm.org','en.wikipedia.org','nature.com'] },
  { id:'build', name:'Code & build', verb:'Build with', kw:['documentation','docs','api','github','stackoverflow','mdn','reference','deploy','repository','issues'], domains:['github.com','developer.mozilla.org','stackoverflow.com','vercel.com','pandas.pydata.org','w3.org'] },
  { id:'plan', name:'Plan, book & travel', verb:'Book / check', kw:['booking','hotel','flight','train','timetable','calendar','weather','forecast','ticket','予約','天気'], domains:['booking.com','calendar.google.com','jorudan.co.jp','jma.go.jp','google.com/travel','maps.google'] },
  { id:'docs', name:'Documents & design', verb:'Finish', kw:['document','draft','notes','checklist','wireframe','presentation','script','slides','資料'], domains:['docs.google.com','notion.so','figma.com','canva.com','drive.google.com'] },
  { id:'buy', name:'Buy & pay', verb:'Decide / pay', kw:['cart','checkout','product page','price','bank','login','payment','購入','支払'], domains:['amazon.','rakuten.','example-bank'] },
  { id:'watch', name:'Watch & learn', verb:'Watch', kw:['youtube','video','watch','tutorial','動画'], domains:['youtube.com','youtu.be','vimeo.com'] },
  { id:'browse', name:'News & browsing', verb:'Skim or close', kw:['news','blog','reddit','discussion','top stories','article','ニュース'], domains:['nhk.or.jp','reddit.com','news'] },
];
function classify(tab) {
  const hay = (tab.title + ' ' + tab.url).toLowerCase();
  let best = null, bestScore = 0;
  for (const c of CLUSTERS) {
    let score = 0;
    for (const d of c.domains) if (hay.includes(d)) score += 3;
    for (const k of c.kw) {
      const kw = k.toLowerCase();
      // word-boundary match for ASCII keywords so "exam" does not fire on "example.com"
      const hit = /^[a-z0-9 ]+$/.test(kw)
        ? new RegExp('\\b' + kw.replace(/ /g, '\\s+') + '\\b').test(hay)
        : hay.includes(kw);
      if (hit) score += 2;
    }
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return best && bestScore >= 2 ? best : { id:'other', name:'Uncategorized — check these', verb:'Check' };
}

/* ---------------- deadline extraction + reviewer ---------------------------- */
const MONTHS = {jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11,
  january:0,february:1,march:2,april:3,june:5,july:6,august:7,september:8,october:9,november:10,december:11};
const URGENCY = /\b(deadline|due|submit|submission|apply|expires?|last chance|final)\b|締切|期限|提出|応募/i;
function extractDeadline(tab, now) {
  const text = tab.title;
  let m;
  if ((m = text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/)))
    return found(new Date(+m[1], +m[2]-1, +m[3]), m[0], now);
  if ((m = text.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?!\d)(?:st|nd|rd|th)?(?:,?\s*(20\d{2}))?/i)))
    return found(new Date(m[3] ? +m[3] : now.getFullYear(), MONTHS[m[1].toLowerCase()], +m[2]), m[0], now);
  if ((m = text.match(/(\d{1,2})月(\d{1,2})日/)))
    return found(new Date(now.getFullYear(), +m[1]-1, +m[2]), m[0], now);
  if ((m = text.match(/\b(\d{1,2})\/(\d{1,2})\b/)) && +m[1] >= 1 && +m[1] <= 12 && +m[2] <= 31)
    return found(new Date(now.getFullYear(), +m[1]-1, +m[2]), m[0] + ' (month/day as written)', now);
  if ((m = text.match(/\b(due|deadline|submit)[^.|]{0,24}\b(today|tomorrow|tonight)\b/i)) ||
      (m = text.match(/\b(today|tomorrow|tonight)\b[^.|]{0,24}\b(due|deadline)\b/i)))
    return { status:'relative', label:'“' + m[0] + '” — as written in the tab', evidence:m[0], date:null };
  if (URGENCY.test(text))
    return { status:'unclear', label:'unclear — check this tab', evidence:null, date:null };
  return { status:'none', label:'No deadline stated in tab text', evidence:null, date:null };
}
function found(date, evidence, now) {
  const days = Math.round((new Date(date.getFullYear(),date.getMonth(),date.getDate()) -
    new Date(now.getFullYear(),now.getMonth(),now.getDate())) / 86400000);
  const label = date.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}) +
    (days < 0 ? ` (${-days}d ago — may be past)` : days === 0 ? ' (today)' : days === 1 ? ' (tomorrow)' : ` (in ${days}d)`);
  return { status:'found', label, evidence, date, days };
}
/* Reviewer: a deadline may only be shown if its evidence text literally
   appears in the source tab title. Anything else is downgraded to unclear. */
function reviewDeadline(tab, dl) {
  if ((dl.status === 'found' || dl.status === 'relative') && dl.evidence) {
    const probe = dl.evidence.replace(/\s*\(month\/day as written\)$/, '');
    if (!tab.title.toLowerCase().includes(probe.toLowerCase().replace(/[“”]/g,'')))
      return { status:'unclear', label:'unclear — check this tab', evidence:null, date:null, reviewed:'downgraded: evidence not in source' };
    return { ...dl, reviewed:'verified against tab text' };
  }
  return { ...dl, reviewed: dl.status === 'unclear' ? 'blocked: urgency implied, no date in source' : 'no deadline claimed' };
}

/* ---------------- archive candidates ---------------------------------------- */
function archiveReason(tab, cluster) {
  const t = tab.title.toLowerCase(), u = tab.url.toLowerCase();
  if (/search|scholar\.google|google\.com\/travel|\/scholar\?/.test(u) || /search —|search results/.test(t))
    return 'Search-results page — re-runnable anytime';
  if (/login|sign in/.test(t) || /\/login\b/.test(u)) return 'Login page — no task content';
  if (/top stories|news —|homepage|^home$/.test(t)) return 'Front page — nothing specific to act on';
  if (/untitled/.test(t)) return 'Untitled document — name it or close it';
  if (cluster.id === 'browse') return 'Reading material with no deadline or action';
  if (cluster.id === 'buy' && /cart/.test(t)) return 'Cart left open — decide or close';
  return null;
}

/* ---------------- triage pipeline ------------------------------------------- */
function triage(text, now = new Date()) {
  const { tabs, skipped } = parseTabs(text);
  const { unique, duplicates } = dedupe(tabs);
  const tasks = unique.map((tab, i) => {
    const cluster = classify(tab);
    const deadline = reviewDeadline(tab, extractDeadline(tab, now));
    const archive = archiveReason(tab, cluster);
    return { id:i, title:tab.title, url:tab.url, normalized:tab.normalized, cluster,
      action: cluster.verb + ': ' + tab.title.replace(/\s*[|–—-]\s*(gmail|lms|youtube|mdn).*$/i,''),
      deadline, archive };
  });
  const byCluster = new Map();
  for (const task of tasks) {
    if (!byCluster.has(task.cluster.id)) byCluster.set(task.cluster.id, { ...task.cluster, tasks:[] });
    byCluster.get(task.cluster.id).tasks.push(task);
  }
  const clusters = [...byCluster.values()].map(c => {
    const foundDl = c.tasks.filter(t => t.deadline.status === 'found');
    const earliest = foundDl.length ? Math.min(...foundDl.map(t => t.deadline.days)) : null;
    const unclear = c.tasks.filter(t => t.deadline.status === 'unclear').length;
    const score = (earliest !== null ? Math.max(0, 60 - earliest * 4) : 0) + unclear * 18 + c.tasks.length;
    const sorted = [...c.tasks].sort((a,b) => taskRank(a) - taskRank(b));
    return { ...c, tasks:sorted, earliest, unclear, score, next: sorted.find(t => !t.archive) || sorted[0] };
  }).sort((a,b) => b.score - a.score);
  const archive = [
    ...duplicates.map(d => ({ title:d.title, url:d.url, reason:'Duplicate of “' + d.duplicateOf + '” (same normalized URL)' })),
    ...tasks.filter(t => t.archive).map(t => ({ title:t.title, url:t.url, reason:t.archive })),
  ];
  const orderedTasks = clusters.flatMap(c => c.tasks.filter(t => !t.archive));
  return { inputCount: tabs.length, skipped, uniqueCount: unique.length,
    duplicateCount: duplicates.length, duplicates, clusters, tasks, orderedTasks, archive,
    unclearCount: tasks.filter(t => t.deadline.status === 'unclear').length,
    datedCount: tasks.filter(t => t.deadline.status === 'found' || t.deadline.status === 'relative').length };
}
function taskRank(t) {
  if (t.deadline.status === 'found') return t.deadline.days;
  if (t.deadline.status === 'relative') return 0.5;
  if (t.deadline.status === 'unclear') return 2;
  return 999;
}
function briefMarkdown(r) {
  const lines = ['# TabTriage brief', '',
    `${r.inputCount} tabs in → ${r.uniqueCount} unique (${r.duplicateCount} duplicates removed), ` +
    `${r.clusters.length} clusters, ${r.datedCount} evidence-backed deadlines, ${r.unclearCount} unclear.`, ''];
  for (const c of r.clusters) {
    lines.push(`## ${c.name} (${c.tasks.length})`, `Next action: ${c.next.action}`, '');
    for (const t of c.tasks)
      lines.push(`- [ ] ${t.action} — deadline: ${t.deadline.label}` +
        (t.deadline.evidence ? ` (evidence: “${t.deadline.evidence}”)` : '') + ` — ${t.url}`);
    lines.push('');
  }
  lines.push('## Archive candidates (safe to close)');
  for (const a of r.archive) lines.push(`- ${a.title} — ${a.reason} — ${a.url}`);
  lines.push('', '_Generated by TabTriage (rule-based, in-browser). Deadlines are only shown when the date appears in the tab text._');
  return lines.join('\n');
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SAMPLE_TABS, parseTabs, normalizeUrl, dedupe, classify, extractDeadline, reviewDeadline, triage, briefMarkdown };
}

/* ---------------- UI --------------------------------------------------------- */
if (typeof document !== 'undefined') {
  const $ = s => document.querySelector(s);
  let result = null, focusIdx = 0;
  const done = new Set(JSON.parse(localStorage.getItem('tabtriage-done') || '[]'));

  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const dlBadge = t => {
    const d = t.deadline;
    if (d.status === 'found' || d.status === 'relative')
      return `<span class="badge ok" title="Reviewer: ${esc(d.reviewed)}">Deadline: ${esc(d.label)}</span>` +
             (d.evidence ? ` <span class="evidence">evidence: “${esc(d.evidence)}”</span>` : '');
    if (d.status === 'unclear')
      return `<span class="badge warn" title="Reviewer: ${esc(d.reviewed)}">unclear - check this tab</span>`;
    return `<span class="badge muted">no deadline in tab text</span>`;
  };

  function render() {
    const r = result; if (!r) return;
    $('#stats').innerHTML = [
      [r.inputCount,'tabs in'],[r.uniqueCount,'unique tabs'],[r.duplicateCount,'duplicates removed'],
      [r.clusters.length,'clusters'],[r.datedCount,'evidence-backed deadlines'],
      [r.unclearCount,'unclear — check tab'],[r.archive.length,'archive candidates'],
    ].map(([n,l]) => `<div class="stat"><strong>${n}</strong><span>${l}</span></div>`).join('');
    $('#pipeline').innerHTML =
      `<span>1. Parse <b>${r.inputCount}</b></span>→<span>2. Dedupe by normalized URL <b>−${r.duplicateCount}</b></span>→` +
      `<span>3. Cluster <b>${r.clusters.length}</b></span>→<span>4. Extract tasks</span>→` +
      `<span>5. Reviewer check <b>${r.unclearCount} unclear</b></span>`;
    $('#brief').innerHTML = r.clusters.map((c,i) => `
      <section class="cluster" aria-label="${esc(c.name)}">
        <header><span class="rank">#${i+1}</span><h3>${esc(c.name)}</h3>
          <span class="count">${c.tasks.length} tabs</span>
          ${c.earliest !== null ? `<span class="badge ok">earliest deadline in ${c.earliest}d</span>` : ''}
          ${c.unclear ? `<span class="badge warn">${c.unclear} unclear</span>` : ''}</header>
        <p class="next"><strong>Next action:</strong> ${esc(c.next.action)} ${dlBadge(c.next)}</p>
        <ul>${c.tasks.map(t => `
          <li class="${done.has(t.normalized) ? 'done' : ''}">
            <label><input type="checkbox" data-done="${esc(t.normalized)}" ${done.has(t.normalized) ? 'checked' : ''}>
            <span>${esc(t.action)}</span></label>
            ${dlBadge(t)}
            <a class="evidence-link" href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">source tab</a>
            ${t.archive ? `<span class="badge muted">archive: ${esc(t.archive)}</span>` : ''}
          </li>`).join('')}</ul>
      </section>`).join('');
    $('#archive-list').innerHTML = r.archive.length ? r.archive.map(a =>
      `<li><a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">${esc(a.title)}</a>
       <span class="reason">${esc(a.reason)}</span></li>`).join('')
      : '<li>Nothing safe to archive yet.</li>';
    $('#results').hidden = false;
    document.querySelectorAll('[data-done]').forEach(cb => cb.addEventListener('change', () => {
      cb.checked ? done.add(cb.dataset.done) : done.delete(cb.dataset.done);
      localStorage.setItem('tabtriage-done', JSON.stringify([...done]));
      cb.closest('li').classList.toggle('done', cb.checked);
    }));
    renderFocus();
  }

  function run(scroll = true) {
    const text = $('#input').value;
    localStorage.setItem('tabtriage-input', text);
    result = triage(text);
    focusIdx = 0;
    if (!result.inputCount) { $('#status').textContent = 'No tabs found — paste lines like “Title | https://…”, or load the sample.'; return; }
    $('#status').textContent = `Triaged ${result.inputCount} tabs into ${result.clusters.length} clusters. ` +
      `${result.duplicateCount} duplicates removed, ${result.unclearCount} deadlines marked unclear instead of guessed.` +
      (result.skipped.length ? ` ${result.skipped.length} line(s) had no URL and were skipped.` : '');
    render();
    if (scroll) $('#results').scrollIntoView({ behavior:'smooth', block:'start' });
  }

  /* accessibility focus mode: one task at a time */
  function renderFocus() {
    if (!result) return;
    const list = result.orderedTasks.filter(t => !done.has(t.normalized));
    const el = $('#focus-card');
    if (!list.length) { el.innerHTML = '<p class="focus-action">All tasks are done or archived.</p>'; $('#focus-meta').textContent=''; return; }
    focusIdx = Math.min(focusIdx, list.length - 1);
    const t = list[focusIdx];
    $('#focus-meta').textContent = `Task ${focusIdx+1} of ${list.length} · ${t.cluster.name}`;
    el.innerHTML = `<p class="focus-action">${esc(t.action)}</p>
      <p class="focus-deadline">${dlBadge(t)}</p>
      <p><a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">Open the source tab</a></p>`;
    el.dataset.speak = `${t.action}. Deadline: ${t.deadline.label}.`;
  }
  function speak() {
    const text = $('#focus-card').dataset.speak; if (!text) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = parseFloat($('#rate').value || '1');
    speechSynthesis.speak(u);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const saved = localStorage.getItem('tabtriage-input');
    if (saved) $('#input').value = saved;
    $('#sample').addEventListener('click', () => {
      $('#input').value = SAMPLE_TABS.join('\n');
      $('#status').textContent = 'Loaded the 47-tab sample session. Press “Triage my tabs”.';
      run();
    });
    $('#run').addEventListener('click', run);
    $('#clear').addEventListener('click', () => { $('#input').value=''; localStorage.removeItem('tabtriage-input'); $('#results').hidden=true; $('#status').textContent='Cleared.'; });
    $('#file').addEventListener('change', e => {
      const f = e.target.files[0]; if (!f) return;
      f.text().then(txt => { $('#input').value = txt; run(); });
    });
    $('#copy-brief').addEventListener('click', async () => {
      if (!result) return;
      await navigator.clipboard.writeText(briefMarkdown(result));
      $('#status').textContent = 'Brief copied as Markdown.';
    });
    $('#download-brief').addEventListener('click', () => {
      if (!result) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([briefMarkdown(result)], {type:'text/markdown'}));
      a.download = 'tabtriage-brief.md'; a.click(); URL.revokeObjectURL(a.href);
    });
    $('#focus-toggle').addEventListener('click', () => {
      const on = document.body.classList.toggle('focus-mode');
      $('#focus-toggle').setAttribute('aria-pressed', on);
      $('#focus-panel').hidden = !on;
      if (on) { if (!result) { $('#input').value = SAMPLE_TABS.join('\n'); run(); } renderFocus(); $('#focus-next').focus(); }
      else speechSynthesis.cancel();
    });
    $('#focus-next').addEventListener('click', () => { focusIdx++; renderFocus(); });
    $('#focus-prev').addEventListener('click', () => { focusIdx = Math.max(0, focusIdx-1); renderFocus(); });
    $('#focus-done').addEventListener('click', () => {
      const list = result.orderedTasks.filter(t => !done.has(t.normalized));
      if (list[focusIdx]) { done.add(list[focusIdx].normalized); localStorage.setItem('tabtriage-done', JSON.stringify([...done])); }
      render();
    });
    $('#speak').addEventListener('click', speak);
    $('#stop-speak').addEventListener('click', () => speechSynthesis.cancel());
    document.addEventListener('keydown', e => {
      if (!document.body.classList.contains('focus-mode')) return;
      if (e.key === 'ArrowRight') { focusIdx++; renderFocus(); }
      if (e.key === 'ArrowLeft') { focusIdx = Math.max(0, focusIdx-1); renderFocus(); }
    });
    // one-click demo: ?demo=1 (and default first visit shows the sample brief)
    const params = new URLSearchParams(location.search);
    if (params.has('demo') || params.has('focus') || !saved) {
      $('#input').value = SAMPLE_TABS.join('\n'); run(false);
    }
    if (params.has('focus')) $('#focus-toggle').click();
  });
}
