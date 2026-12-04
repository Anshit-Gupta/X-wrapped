/* X Wrapped — CSV processing runs in the browser. */
(() => {
  'use strict';

  const SITE_NAME = '■ xwrapped';
  const SHARE_CAPTION = "Here's my X Wrapped!\n\nGet your X Wrap here: x-wrappedd.vercel.app";
  const SHARE_PASTE_HINT = 'Paste the copied card into your X draft. On desktop, use Ctrl+V or ⌘V.';
  const MADE_BY = { handle: '@AnshitGupta7x7', url: 'https://x.com/AnshitGupta7x7' };
  const AUTO_MS = 6500;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

  /* ---------------- formatting ---------------- */
  const pad = n => String(n).padStart(2, '0');
  const dkey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fmtN = n => Math.round(n).toLocaleString('en-US');
  const fmtC = n => {
    n = Math.round(n); const a = Math.abs(n);
    if (a >= 999500) return (n / 1e6).toFixed(a >= 9.95e6 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (a >= 9950) return Math.round(n / 1e3) + 'K';
    if (a >= 1000) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    return String(n);
  };
  const fmtX = r => (r >= 10 ? Math.round(r) : r.toFixed(1).replace(/\.0$/, '')) + '×';
  const fmtDate = d => `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------------- CSV ---------------- */
  function parseCSV(text) {
    text = text.replace(/^﻿/, '');
    const rows = []; let row = [], field = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
        else field += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); rows.push(row); row = []; field = '';
      } else field += c;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.filter(r => r.some(v => v.trim() !== ''));
  }

  function parseDate(s) {
    s = String(s || '').trim();
    let m = s.match(/([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/);
    if (m && MON[m[1].toLowerCase()] !== undefined) return new Date(+m[3], MON[m[1].toLowerCase()], +m[2]);
    m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return new Date(+m[3], +m[1] - 1, +m[2]);
    const d = new Date(s);
    return isNaN(d) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  const FIELDS = {
    impressions: ['impressions'],
    likes: ['likes'],
    engagements: ['engagements'],
    bookmarks: ['bookmarks'],
    shares: ['shares'],
    follows: ['new follows', 'follows', 'new followers'],
    unfollows: ['unfollows'],
    replies: ['replies'],
    reposts: ['reposts', 'retweets'],
    visits: ['profile visits'],
    posts: ['create post', 'create posts', 'posts'],
    videoViews: ['video views'],
  };

  function readRows(text) {
    const table = parseCSV(text);
    if (table.length < 2) throw new Error('That file looks empty.');
    const head = table[0].map(h => h.trim().toLowerCase());
    const di = head.indexOf('date');
    if (di < 0) throw new Error('No “Date” column found. Export the Overview CSV from X Analytics.');
    const idx = {};
    for (const [k, names] of Object.entries(FIELDS)) idx[k] = head.findIndex(h => names.includes(h));
    if (idx.impressions < 0) throw new Error('No “Impressions” column. Is this the X Analytics Overview CSV?');
    const num = v => { const n = parseFloat(String(v ?? '').replace(/[,\s]/g, '')); return isFinite(n) ? n : 0; };
    const seen = new Set(), rows = [];
    for (const r of table.slice(1)) {
      const date = parseDate(r[di]); if (!date) continue;
      const key = dkey(date); if (seen.has(key)) continue; seen.add(key);
      const o = { date, key };
      for (const k in FIELDS) o[k] = idx[k] >= 0 ? num(r[idx[k]]) : 0;
      rows.push(o);
    }
    if (!rows.length) throw new Error('Couldn’t read any dates from that file.');
    return { rows, hasPosts: idx.posts >= 0 && rows.some(r => r.posts > 0), hasVideoViews: idx.videoViews >= 0 };
  }

  /* ---------------- stats ---------------- */
  function computeStats({ rows: all, hasPosts, hasVideoViews }) {
    const byYear = {};
    all.forEach(r => { const y = r.date.getFullYear(); byYear[y] = (byYear[y] || 0) + 1; });
    const year = +Object.entries(byYear).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
    const rows = all.filter(r => r.date.getFullYear() === year).sort((a, b) => a.date - b.date);
    const days = rows.length;

    const t = {};
    Object.keys(FIELDS).forEach(k => (t[k] = rows.reduce((s, r) => s + r[k], 0)));

    const isActive = r => (hasPosts ? r.posts > 0 : r.engagements > 0);
    const map = new Map(rows.map(r => [r.key, r]));
    const first = rows[0].date, last = rows[days - 1].date;

    let streak = 0, cur = 0;
    for (let d = new Date(first); d <= last; d.setDate(d.getDate() + 1)) {
      const r = map.get(dkey(d));
      if (r && isActive(r)) { cur++; streak = Math.max(streak, cur); } else cur = 0;
    }
    const activeDays = rows.filter(isActive).length;

    const sorted = rows.map(r => r.impressions).sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] || 0;
    const viral = rows.reduce((a, b) => (b.impressions > a.impressions ? b : a));
    const top5 = sorted.slice(-5).reduce((s, v) => s + v, 0);
    const top5Share = t.impressions ? top5 / t.impressions : 0;

    const months = Array.from({ length: 12 }, () => ({ impressions: 0, posts: 0, days: 0 }));
    rows.forEach(r => { const m = months[r.date.getMonth()]; m.impressions += r.impressions; m.posts += r.posts; m.days++; });
    const bestMonth = months.reduce((bi, m, i, a) => (m.impressions > a[bi].impressions ? i : bi), 0);

    const wd = Array.from({ length: 7 }, () => ({ impr: 0, n: 0 }));
    rows.forEach(r => { const w = wd[(r.date.getDay() + 6) % 7]; w.impr += r.impressions; w.n++; });
    const wAvg = w => (w.n ? w.impr / w.n : 0);
    const bestWeekday = wd.reduce((bi, w, i, a) => (wAvg(w) > wAvg(a[bi]) ? i : bi), 0);
    const perDay = t.impressions / days;
    const weekdayLift = perDay ? wAvg(wd[bestWeekday]) / perDay : 1;

    const half = a => (a.length ? a.reduce((s, r) => s + r.impressions, 0) / a.length : 0);
    const h1 = rows.filter(r => r.date.getMonth() < 6), h2 = rows.filter(r => r.date.getMonth() >= 6);
    const growth = h1.length >= 30 && h2.length >= 30 && half(h1) > 0 ? half(h2) / half(h1) - 1 : null;

    const s = {
      year, rows, first, last, days, totals: t, hasPosts, hasVideoViews, activeDays, streak, median, viral,
      viralRatio: median > 0 ? viral.impressions / median : null,
      top5Share, months, bestMonth, bestWeekday, weekdayLift, perDay, growth,
      days10k: rows.filter(r => r.impressions >= 10000).length,
      netFollows: t.follows - t.unfollows,
      engRate: t.impressions ? t.engagements / t.impressions : 0,
    };
    s.persona = pickPersona(s);
    return s;
  }

  const PERSONA_CUTOFF = 0.3;
  const percent = value => `${Math.round(value * 100)}%`;
  const ratio = (value, total) => total > 0 ? value / total : 0;

  function personaScore(value, threshold, max) {
    if (value < threshold) return 0;
    // A strong result starts at 0.4. Ratios without a ceiling approach 1 as they grow.
    const strength = max ? (value - threshold) / (max - threshold) : 1 - threshold / value;
    return Math.min(1, 0.4 + 0.6 * strength);
  }

  function comebackRatio(s) {
    // Compare three consecutive, non-overlapping three-month windows ending in the last CSV month.
    const end = s.last.getMonth() + 1;
    if (end < 9) return 0;
    const averages = [];
    for (let start = end - 9; start < end; start += 3) {
      const window = s.months.slice(start, start + 3);
      if (window.some(month => !month.days)) return 0;
      const impressions = window.reduce((sum, month) => sum + month.impressions, 0);
      const days = window.reduce((sum, month) => sum + month.days, 0);
      averages.push(impressions / days);
    }
    const [before, dip, recent] = averages;
    return dip < before ? ratio(recent, dip) : 0;
  }

  function scorePersonas(s) {
    const t = s.totals;
    const activeShare = ratio(s.activeDays, s.days);
    const halfRatio = s.growth === null ? 0 : s.growth + 1;
    const replyRatio = ratio(t.replies, t.likes);
    const bookmarkRatio = ratio(t.bookmarks, t.likes);
    const followRate = 1000 * ratio(t.follows, t.impressions);
    const weekendPosts = s.rows.reduce((sum, row) => {
      const day = row.date.getDay();
      return day === 0 || day === 6 ? sum + row.posts : sum;
    }, 0);
    const weekendShare = ratio(weekendPosts, t.posts);
    const videoRatio = ratio(t.videoViews, t.impressions);
    const recovery = comebackRatio(s);

    return [
      { name: 'The Viral Sniper', short: 'Viral Sniper', icon: 'bolt',
        score: s.viral.impressions >= 20000 ? personaScore(s.top5Share, 0.4, 1) : 0,
        line: `Your top 5 days drew ${percent(s.top5Share)} of your impressions. Your biggest day alone reached ${fmtN(s.viral.impressions)} impressions.`,
        reason: `Top 5 days = ${percent(s.top5Share)} of reach` },
      { name: 'The Daily Grinder', short: 'Daily Grinder', icon: 'flame',
        score: personaScore(activeShare, 0.7, 1),
        line: `You showed up on ${s.activeDays} of ${s.days} days, with a longest streak of ${s.streak} days.`,
        reason: `${percent(activeShare)} of days active` },
      { name: 'The Breakout', short: 'Breakout', icon: 'rocket',
        score: personaScore(halfRatio, 2),
        line: `You averaged ${fmtX(halfRatio)} as many daily impressions in July–December as in January–June.`,
        reason: `${fmtX(halfRatio)} daily reach in H2` },
      { name: 'The Conversation Starter', short: 'Conversation Starter', icon: 'chat',
        score: personaScore(replyRatio, 0.3),
        line: `Your posts received ${fmtN(t.replies)} replies and ${fmtN(t.likes)} likes.`,
        reason: `${percent(replyRatio)} replies to likes` },
      { name: 'The Bookmark Magnet', short: 'Bookmark Magnet', icon: 'bookmark',
        score: personaScore(bookmarkRatio, 0.2),
        line: `People bookmarked your posts ${fmtN(t.bookmarks)} times and liked them ${fmtN(t.likes)} times.`,
        reason: `${percent(bookmarkRatio)} bookmarks to likes` },
      { name: 'The Follower Magnet', short: 'Follower Magnet', icon: 'followers',
        score: personaScore(followRate, 1.5),
        line: `You gained ${fmtN(t.follows)} new follows from ${fmtN(t.impressions)} impressions.`,
        reason: `${followRate.toFixed(1)} follows / 1K impressions` },
      { name: 'The Weekend Warrior', short: 'Weekend Warrior', icon: 'calendar',
        score: personaScore(weekendShare, 0.4, 1),
        line: `You published ${fmtN(weekendPosts)} of your ${fmtN(t.posts)} posts on Saturdays and Sundays.`,
        reason: `${percent(weekendShare)} of posts on weekends` },
      { name: 'The Video Star', short: 'Video Star', icon: 'video',
        score: s.hasVideoViews ? personaScore(videoRatio, 0.15) : 0,
        line: `You got ${fmtN(t.videoViews)} video views across ${fmtN(t.impressions)} impressions.`,
        reason: `${percent(videoRatio)} video views to impressions` },
      { name: 'The Comeback Kid', short: 'Comeback Kid', icon: 'rebound',
        score: personaScore(recovery, 2),
        line: `After a dip, your last 3 months averaged ${fmtX(recovery)} as many daily impressions as the 3 months before.`,
        reason: `${fmtX(recovery)} daily reach after a dip` },
      { name: 'The Steady Builder', short: 'Steady Builder', icon: 'bricks',
        score: PERSONA_CUTOFF,
        line: `You showed up on ${s.activeDays} of ${s.days} days and earned ${fmtN(t.impressions)} impressions.`,
        reason: `${s.activeDays} active days` },
    ];
  }

  function pickPersona(s) {
    const personas = scorePersonas(s);
    return personas.reduce((best, persona) => persona.score > best.score ? persona : best, personas.at(-1));
  }

  function debugPersonas(stats = story.stats) {
    if (!stats) return;
    for (const { name, score } of scorePersonas(stats)) console.log(name, score);
  }

  const ICONS = {
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>',
    rocket: '<path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2M9 12a22 22 0 0 1 11-9 22 22 0 0 1-9 11l-2 2-2-2 2-2zM9 12H5l2-4h5M12 15v4l4-2v-5"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
    bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
    flame: '<path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-5 5-5 8-1-1-2-2-2-4-2 2-2 5-2 8 0 4 3 7 7 7z"/>',
    followers: '<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v2M19 8v6m-3-3h6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-8 5h4m-4 3h4"/>',
    video: '<rect x="2" y="5" width="14" height="14" rx="3"/><path d="m16 10 6-3v10l-6-3"/>',
    rebound: '<path d="m3 8 6 7 12-11m-7 0h7v7"/>',
    bricks: '<path d="M3 6h18v4H3zM3 14h18v4H3zM9 6v4M15 14v4"/>',
  };
  const icon = (k, size = 44) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">${ICONS[k]}</svg>`;

  /* ---------------- visuals ---------------- */
  function levelFn(s) {
    const metric = r => (s.hasPosts ? r.posts : r.impressions);
    const vals = s.rows.map(metric).filter(v => v > 0).sort((a, b) => a - b);
    const q = p => (vals.length ? vals[Math.min(vals.length - 1, Math.floor(p * vals.length))] : 0);
    const [q1, q2, q3] = [q(0.25), q(0.5), q(0.8)];
    return r => { const v = metric(r); if (v <= 0) return 0; if (v <= q1) return 1; if (v <= q2) return 2; if (v <= q3) return 3; return 4; };
  }

  function calendars(s) {
    const map = new Map(s.rows.map(r => [r.key, r])); const lv = levelFn(s);
    let h = '<div class="cals">';
    for (let m = 0; m < 12; m++) {
      const off = (new Date(s.year, m, 1).getDay() + 6) % 7;
      const dim = new Date(s.year, m + 1, 0).getDate();
      h += `<div class="cal"><div class="cal-m mono">${MONTHS[m]}</div><div class="cal-g">` + '<i class="e"></i>'.repeat(off);
      for (let d = 1; d <= dim; d++) {
        const r = map.get(`${s.year}-${pad(m + 1)}-${pad(d)}`);
        h += r ? `<i class="l${lv(r)}"></i>` : '<i class="f"></i>';
      }
      h += '</div></div>';
    }
    return h + '</div>';
  }

  function strip(s) {
    const map = new Map(s.rows.map(r => [r.key, r])); const lv = levelFn(s);
    const start = new Date(s.year, 0, 1), end = new Date(s.year, 11, 31);
    let h = '<div class="strip">' + '<i class="e"></i>'.repeat((start.getDay() + 6) % 7);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const r = map.get(dkey(d));
      h += r ? `<i class="l${lv(r)}"></i>` : '<i class="f"></i>';
    }
    return h + '</div>';
  }

  function spark(s) {
    const W = 300, H = 110, vals = s.rows.map(r => r.impressions), n = vals.length;
    const max = Math.max(...vals) || 1;
    const x = i => (i / Math.max(1, n - 1)) * W, y = v => H - 3 - (v / max) * (H - 16);
    const line = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const vi = s.rows.indexOf(s.viral);
    return `<svg class="spark" viewBox="-6 -6 ${W + 12} ${H + 12}">
      <polyline points="0,${H} ${line} ${W},${H}" fill="currentColor" opacity=".12" stroke="none"/>
      <polyline points="${line}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
      <circle cx="${x(vi)}" cy="${y(s.viral.impressions)}" r="6" fill="var(--pink)" stroke="currentColor" stroke-width="2.5"/>
    </svg>`;
  }

  /* ---------------- slides ---------------- */
  function buildSlides(s, who) {
    const t = s.totals;
    const at = who.handle ? '@' + who.handle : 'X WRAPPED';
    const init = (who.handle || 'X')[0].toUpperCase();
    const foot = `<div class="s-foot mono"><span>${esc(at)}</span><span>${s.year} edition</span></div>`;
    const count = (v, fmt = 'c', pre = '') => `data-count="${v}" data-fmt="${fmt}" data-pre="${pre}"`;
    const F = (v, fmt) => (fmt === 'n' ? fmtN(v) : fmtC(v));
    const big = (v, fmt = 'c', pre = '') => `<span ${count(v, fmt, pre)}>${pre}${F(v, fmt)}</span>`;
    const S = [];

    // 1 — intro
    S.push(['green', `
      <div class="avatar-tile reveal">${esc(init)}</div>
      <h2 class="hey fit reveal d1">Hey,<br/>${esc(who.handle || 'you')}.</h2>
      <p class="sub reveal d2">${s.hasPosts && t.posts
        ? `You posted <b>${fmtN(t.posts)}</b> times this year.`
        : `You showed up on <b>${s.activeDays}</b> days this year.`}<br/>Let’s rewind it.</p>
      <div class="blob" style="--blob:var(--blue)"></div>${foot}`]);

    // 2 — reach
    S.push(['blue', `
      <div class="kicker reveal">Impressions</div>
      <div class="big fit reveal d1">${big(t.impressions)}</div>
      <p class="headline reveal d2">times people saw your posts this year.</p>
      <p class="sub reveal d3">That’s about <b>${fmtC(s.perDay)}</b> views a day, every day, for ${s.days} days.</p>
      ${s.growth !== null && s.growth > 0.05 ? `<div class="chip-row reveal d4"><span class="chip">↑ ${Math.round(s.growth * 100)}% more daily reach in H2 vs H1</span></div>` : ''}
      <div class="blob circle" style="--blob:var(--pink)"></div>${foot}`]);

    // 3 — viral day
    const v = s.viral;
    S.push(['lime', `
      <div class="kicker reveal">Your viral day</div>
      <div class="big fit reveal d1">${fmtDate(v.date)}</div>
      <p class="headline reveal d2">${fmtC(v.impressions)} impressions in a single day.</p>
      <div class="spark-wrap reveal d3">${spark(s)}<div class="spark-cap mono"><span>Jan</span><span>Your year</span><span>${MONTHS[s.last.getMonth()]}</span></div></div>
      <p class="sub reveal d4">${s.viralRatio && s.viralRatio >= 2 ? `That’s <b>${fmtX(s.viralRatio)}</b> your typical day.` : 'Your biggest day of the year.'}
        ${v.follows ? ` It brought <b>${fmtN(v.follows)}</b> new followers.` : ''}</p>
      ${foot}`]);

    // 4 — streak
    const dots = Math.min(s.streak, 21);
    S.push(['pink', `
      <div class="kicker reveal">Showing up</div>
      <div class="big reveal d1">${big(s.streak, 'n')}</div>
      <p class="headline reveal d2">days in a row. Your longest posting streak.</p>
      <div class="dots">${Array.from({ length: dots }, (_, i) => `<i style="animation-delay:${0.45 + i * 0.04}s"></i>`).join('')}</div>
      <p class="sub reveal d4">${s.hasPosts ? `<b>${fmtN(t.posts)}</b> posts across <b>${s.activeDays}</b> active days.` : `<b>${s.activeDays}</b> active days this year.`}</p>
      <div class="blob top" style="--blob:var(--lime)"></div>${foot}`]);

    // 5 — heatmap
    S.push(['paper', `
      <div class="kicker reveal">Your year, day by day</div>
      <p class="headline reveal d1" style="margin-top:0">Every square is a day. Greener means ${s.hasPosts ? 'more posts' : 'more reach'}.</p>
      <div class="reveal d2">${calendars(s)}</div>
      <div class="legend mono reveal d3"><span>Less</span><i></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><span>More</span><span class="sp"></span><span>${s.activeDays} active days</span></div>
      ${foot}`]);

    // 6 — peak month
    const mmax = Math.max(...s.months.map(m => m.impressions)) || 1;
    S.push(['orange', `
      <div class="kicker reveal">Peak month</div>
      <div class="big md fit reveal d1">${MONTHS_FULL[s.bestMonth]}</div>
      <p class="headline reveal d2">${fmtC(s.months[s.bestMonth].impressions)} impressions in one month.</p>
      <div class="bars reveal d3">${s.months.map((m, i) => `<div><b class="${i === s.bestMonth ? 'top' : ''}" style="height:${Math.max(2, (m.impressions / mmax) * 100)}%;animation-delay:${0.35 + i * 0.04}s"></b><span>${MONTHS[i][0]}</span></div>`).join('')}</div>
      <p class="sub reveal d4">Best day to post: <b>${DAYS_FULL[s.bestWeekday]}s</b>${s.weekdayLift >= 1.15 ? `, about ${fmtX(s.weekdayLift)} your average reach` : ''}.</p>
      ${foot}`]);

    // 7 — love
    S.push(['lav', `
      <div class="kicker reveal">The love</div>
      <p class="headline reveal d1" style="margin-top:0">Your people showed up.</p>
      <div class="tiles reveal d2">
        <div class="tile"><div class="mono">Likes</div><div class="v">${big(t.likes)}</div></div>
        <div class="tile"><div class="mono">Replies</div><div class="v">${big(t.replies)}</div></div>
        <div class="tile"><div class="mono">Reposts</div><div class="v">${big(t.reposts)}</div></div>
        <div class="tile"><div class="mono">Bookmarks</div><div class="v">${big(t.bookmarks)}</div></div>
      </div>
      <p class="sub reveal d3">${t.bookmarks ? `<b>${fmtN(t.bookmarks)}</b> times, someone saved your post to come back to it.` : `<b>${(s.engRate * 100).toFixed(1)}%</b> engagement rate across the year.`}</p>
      <div class="blob circle" style="--blob:var(--green)"></div>${foot}`]);

    // 8 — followers
    const net = s.netFollows;
    S.push(['ink', `
      <div class="kicker reveal">New followers</div>
      <div class="big fit reveal d1" style="color:var(--lime)">${big(net > 0 ? net : t.follows, 'c', '+')}</div>
      <p class="headline reveal d2">${net > 0 ? 'net new followers this year.' : 'people hit follow this year.'}</p>
      <div class="tiles reveal d3">
        <div class="tile"><div class="mono">Profile visits</div><div class="v">${big(t.visits)}</div></div>
        <div class="tile"><div class="mono">10K+ days</div><div class="v">${big(s.days10k, 'n')}</div></div>
      </div>
      <p class="sub reveal d4">${net > 0 ? `<b>${fmtN(t.follows)}</b> follows, <b>${fmtN(t.unfollows)}</b> unfollows. Still a win.` : 'Every follower is a person who chose your timeline.'}</p>
      ${foot}`]);

    // 9 — persona
    const P = s.persona;
    const words = P.name.split(' ');
    S.push(['blue', `
      <div class="persona-icon reveal">${icon(P.icon)}</div>
      <div class="kicker reveal d1">Your X personality</div>
      <div class="persona-name reveal d2">${words.map(w => `<span class="fit">${esc(w)}</span>`).join('')}</div>
      <p class="sub reveal d3">${esc(P.line)}</p>
      <div class="chip-row reveal d4">
        <span class="chip">${esc(P.reason)}</span>
        <span class="chip solid">${(s.engRate * 100).toFixed(1)}% eng. rate</span>
        <span class="chip">Peak: ${MONTHS[s.bestMonth]}</span>
        <span class="chip">${s.streak}-day streak</span>
      </div>
      ${foot}`]);

    // 10 — share card
    S.push(['final', finalSlide(s, who, init)]);

    return S.map(([theme, html], i) =>
      `<article class="slide${theme === 'final' ? ' final' : ''}" data-theme="${theme}" data-i="${i}">${html}</article>`).join('');
  }

  function finalSlide(s, who, init) {
    const t = s.totals;
    const at = who.handle ? '@' + who.handle : 'my year on X';
    const mmax = Math.max(...s.months.map(m => m.impressions)) || 1;
    const followVal = s.netFollows > 0 ? s.netFollows : t.follows;
    return `
      <div class="card" id="share-card" data-c="paper">
        <div class="c-head">
          <div class="c-av">${esc(init)}</div>
          <div>
            <div class="c-title">My ${s.year}</div>
            <div class="c-meta"><span class="c-handle">${esc(at)}</span><span class="c-badge">${esc(s.persona.short)}</span></div>
          </div>
        </div>
        <div class="c-row r1">
          <div class="ct blue"><span class="l">Impressions</span><span class="v xl fit">${fmtC(t.impressions)}</span>
            <div class="mini-bars">${s.months.map((m, i) => `<i class="${i === s.bestMonth ? 'top' : ''}" style="height:${Math.max(6, (m.impressions / mmax) * 100)}%"></i>`).join('')}</div></div>
          <div class="ct pink"><span class="l">Streak</span><span class="v lg fit">${s.streak}</span><span class="s">days in a row</span>
            <div class="mini-dots">${'<i></i>'.repeat(Math.min(7, s.streak))}</div></div>
        </div>
        <div class="c-row r2">
          <div class="ct lime"><span class="l">${s.hasPosts ? 'Posts' : 'Active days'}</span><span class="v md fit">${s.hasPosts ? fmtC(t.posts) : s.activeDays}</span></div>
          <div class="ct orange"><span class="l">Best month</span><span class="v md fit">${MONTHS[s.bestMonth]}</span></div>
          <div class="ct lav"><span class="l">Followers</span><span class="v md fit">+${fmtC(followVal)}</span></div>
        </div>
        <div class="c-line"><span class="l">Viral day</span><span class="v">${fmtDate(s.viral.date)} · ${fmtC(s.viral.impressions)}</span></div>
        <div class="c-line"><span class="l">Likes · Replies</span><span class="v">${fmtC(t.likes)} · ${fmtC(t.replies)}</span></div>
        ${strip(s)}
        <div class="c-foot"><span>${esc(SITE_NAME)}</span><span>Wrapped ${s.year}</span></div>
      </div>

      <div class="swatch-label mono">Swipe styles</div>
      <div class="swatches" id="swatches">
        <button data-c="paper" class="on" style="background:var(--paper)" aria-label="Cream"></button>
        <button data-c="ink" style="background:#121212;border-color:#555" aria-label="Dark"></button>
        <button data-c="green" style="background:var(--green)" aria-label="Green"></button>
        <button data-c="blue" style="background:var(--blue)" aria-label="Blue"></button>
        <button data-c="pink" style="background:var(--pink)" aria-label="Pink"></button>
      </div>

      <p class="share-hint" id="share-hint" role="status">${SHARE_PASTE_HINT}</p>
      <div class="actions">
        <button class="btn primary" id="share-btn" aria-describedby="share-hint">Copy &amp; open X</button>
        <button class="btn ghost" id="save-btn">Save image</button>
      </div>
      <div class="mini-actions mono">
        <button id="replay-btn">↺ Replay</button>
        <button id="copy-btn">Copy image</button>
        <button id="composer-btn" aria-describedby="share-hint" hidden>Copy &amp; open X</button>
        <button id="new-btn">New file →</button>
      </div>
      <a class="final-madeby mono" href="${MADE_BY.url}" target="_blank" rel="noopener">Made by ${MADE_BY.handle}</a>`;
  }

  /* ---------------- story controller ---------------- */
  const story = { i: 0, n: 0, elapsed: 0, last: 0, paused: false, raf: 0, stats: null, who: null };
  window.debugPersonas = debugPersonas;

  function fitAll(root) {
    $$('.fit', root).forEach(el => {
      el.style.fontSize = '';
      let fs = parseFloat(getComputedStyle(el).fontSize);
      while (el.scrollWidth > el.clientWidth + 1 && fs > 12) { fs -= 1; el.style.fontSize = fs + 'px'; }
    });
  }

  function runCounts(slide) {
    $$('[data-count]', slide).forEach(n => {
      const to = +n.dataset.count, fmt = n.dataset.fmt, pre = n.dataset.pre || '';
      const F = v => pre + (fmt === 'n' ? fmtN(v) : fmtC(v));
      if (reduceMotion) { n.textContent = F(to); return; }
      const t0 = performance.now(), D = 1200;
      const step = now => {
        const p = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - p, 3);
        n.textContent = F(to * e);
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  function go(i) {
    const slides = $$('.slide');
    story.i = Math.max(0, Math.min(story.n - 1, i));
    slides.forEach((s, k) => s.classList.toggle('active', k === story.i));
    const cur = slides[story.i];
    $('#phone').dataset.theme = cur.dataset.theme;
    $$('#progress i').forEach((b, k) => (b.style.width = k < story.i ? '100%' : k === story.i && story.i === story.n - 1 ? '100%' : '0%'));
    story.elapsed = 0;
    $('#prev-btn').disabled = story.i === 0;
    $('#next-btn').disabled = story.i === story.n - 1;
    runCounts(cur);
    if (story.i === story.n - 1) prepareShareFile();
  }

  function tick(now) {
    const dt = story.last ? now - story.last : 0;
    story.last = now;
    if (!story.paused && story.i < story.n - 1 && !document.hidden) {
      story.elapsed += dt;
      const bar = $$('#progress i')[story.i];
      if (bar) bar.style.width = Math.min(100, (story.elapsed / AUTO_MS) * 100) + '%';
      if (story.elapsed >= AUTO_MS) go(story.i + 1);
    }
    story.raf = requestAnimationFrame(tick);
  }

  async function startStory(stats, who, photoHandle = who.handle) {
    story.stats = stats; story.who = who;
    $('#slides').innerHTML = buildSlides(stats, who);
    story.n = $$('.slide').length;
    $('#progress').innerHTML = '<span><i></i></span>'.repeat(story.n);
    show('story');
    if (photoHandle) loadProfilePhoto(photoHandle, who);
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    fitAll($('#slides'));
    bindFinal();
    go(0);
    cancelAnimationFrame(story.raf); story.last = 0;
    story.raf = requestAnimationFrame(tick);
  }

  async function loadProfilePhoto(handle, who) {
    try {
      const response = await fetch(`https://unavatar.io/x/${encodeURIComponent(handle)}?fallback=false`, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(4000),
      });
      if (!response.ok) return;
      const blob = await response.blob();
      if (!/^image\/(avif|gif|jpeg|png|webp)$/i.test(blob.type)) return;
      // A local image source lets html2canvas include the photo in the exported card.
      const source = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      const photo = new Image();
      photo.alt = '';
      photo.src = source;
      await photo.decode();
      if (story.who !== who || !$('#story').classList.contains('active')) return;
      $$('.avatar-tile, .c-av', $('#slides')).forEach(tile => tile.replaceChildren(photo.cloneNode()));
      if ($('.slide.final.active')) prepareShareFile();
    } catch {
      // The initial is already visible when lookup or image decoding fails.
    }
  }

  function show(id) {
    $$('.screen').forEach(s => s.classList.toggle('active', s.id === id));
    document.querySelector('meta[name=theme-color]').content = id === 'story' ? '#0a0a0a' : '#f4f1ea';
    window.scrollTo(0, 0);
  }

  function exitStory() {
    cancelAnimationFrame(story.raf);
    show('landing');
  }

  /* tap / hold navigation */
  (function bindPhone() {
    const phone = $('#phone');
    let downAt = 0, holdTimer = 0, held = false;
    phone.addEventListener('pointerdown', e => {
      if (e.target.closest('button, a, .final')) return;
      downAt = Date.now(); held = false;
      holdTimer = setTimeout(() => { held = true; story.paused = true; }, 220);
    });
    const end = e => {
      clearTimeout(holdTimer);
      if (!downAt) return;
      const wasHeld = held; downAt = 0; story.paused = false;
      if (wasHeld || e.type === 'pointercancel') return;
      if (e.target.closest('button, a, .final')) return;
      const r = phone.getBoundingClientRect();
      (e.clientX - r.left < r.width * 0.33) ? go(story.i - 1) : go(story.i + 1);
    };
    phone.addEventListener('pointerup', end);
    phone.addEventListener('pointercancel', end);
    phone.addEventListener('contextmenu', e => e.preventDefault());

    $('#prev-btn').onclick = () => go(story.i - 1);
    $('#next-btn').onclick = () => go(story.i + 1);
    $('#close-btn').onclick = exitStory;
    document.addEventListener('keydown', e => {
      if (!$('#story').classList.contains('active')) return;
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); go(story.i + 1); }
      if (e.key === 'ArrowLeft') go(story.i - 1);
      if (e.key === 'Escape') exitStory();
    });
  })();

  /* ---------------- share ---------------- */
  let sharePreview;

  function bindFinal() {
    const card = $('#share-card');
    sharePreview = null;
    $$('#swatches button').forEach(b => b.onclick = () => {
      $$('#swatches button').forEach(x => x.classList.toggle('on', x === b));
      card.dataset.c = b.dataset.c;
      prepareShareFile();
    });
    $('#share-btn').onclick = shareToX;
    $('#composer-btn').onclick = openXComposer;
    $('#save-btn').onclick = async () => { const blob = await renderCard(); if (blob) { download(blob); toast('Saved! Now flex it on X.'); } };
    $('#copy-btn').onclick = copyImage;
    $('#replay-btn').onclick = () => go(0);
    $('#new-btn').onclick = exitStory;
  }

  async function renderCard() {
    if (!window.html2canvas) { toast('Image tool still loading, try again in a sec.'); return null; }
    const card = $('#share-card');
    try {
      if (document.fonts) await document.fonts.ready;
      const canvas = await html2canvas(card, { scale: 3, backgroundColor: null, useCORS: true, logging: false });
      return await new Promise(res => canvas.toBlob(res, 'image/png'));
    } catch (err) {
      console.error(err); toast('Couldn’t make the image. Try a screenshot instead.'); return null;
    }
  }

  function download(blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `x-wrapped-${story.stats.year}.png`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  async function prepareShareFile() {
    if (!navigator.share || !navigator.canShare || !matchMedia('(pointer: coarse)').matches || !window.html2canvas) return;
    const card = $('#share-card');
    const avatar = $('.c-av img', card);
    const theme = card.dataset.c;
    const width = card.clientWidth;
    if (sharePreview?.card === card && sharePreview.avatar === avatar && sharePreview.theme === theme && sharePreview.width === width) return;

    // Prepare the PNG before the click so the browser still has its user activation.
    const preview = { card, avatar, theme, width, file: null };
    sharePreview = preview;
    const btn = $('#share-btn');
    btn.disabled = true;
    btn.textContent = 'Preparing image…';
    try {
      const blob = await renderCard();
      if (!blob || sharePreview !== preview) return;
      const file = new File([blob], `x-wrapped-${story.stats.year}.png`, { type: 'image/png' });
      if (navigator.canShare({ files: [file], text: SHARE_CAPTION })) preview.file = file;
    } catch {
      // File sharing is optional. The web composer remains available.
    } finally {
      if (sharePreview === preview) {
        btn.textContent = preview.file ? 'Share on X' : 'Copy & open X';
        btn.disabled = false;
        $('#composer-btn').hidden = !preview.file;
        $('#share-hint').textContent = preview.file ? 'Choose X in your share sheet, or use Copy & open X and paste the card.' : SHARE_PASTE_HINT;
      }
    }
  }

  async function shareToX() {
    const file = sharePreview?.file;
    if (file) {
      try {
        await navigator.share({ files: [file], text: SHARE_CAPTION });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    await openXComposer();
  }

  async function openXComposer() {
    const url = 'https://x.com/intent/tweet?text=' + encodeURIComponent(SHARE_CAPTION);
    const copied = await copyCardToClipboard(sharePreview?.file);
    $('#share-hint').textContent = copied
      ? `Card copied. ${SHARE_PASTE_HINT}`
      : 'Clipboard unavailable. Use Save image, then attach the card in X.';

    const composer = window.open('', '_blank');
    if (composer) {
      composer.opener = null;
      composer.location.replace(url);
    } else {
      window.location.assign(url);
    }
  }

  async function copyCardToClipboard(file) {
    if (!navigator.clipboard || !window.ClipboardItem) return false;
    try {
      const blobPromise = (file ? Promise.resolve(file) : renderCard()).then(blob => {
        if (!blob) throw new Error('No image to copy');
        return blob;
      });
      // Some browsers reject the clipboard write before the image finishes rendering.
      blobPromise.catch(() => {});
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })]);
      return true;
    } catch { return false; }
  }

  async function copyImage() {
    const copied = await copyCardToClipboard();
    toast(copied ? 'Copied. Paste it straight into your post.' : 'Copy not supported here. Use Save image.');
  }

  let toastT = 0;
  function toast(msg) {
    const el = $('#toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 3200);
  }

  /* ---------------- input ---------------- */
  const cleanHandle = v => (v || '').replace(/^@/, '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 15);

  function handleFile(file) {
    if (!file) return;
    if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') { toast('That’s not a CSV. Export the Overview CSV from X Analytics.'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const stats = computeStats(readRows(reader.result));
        if (stats.days < 14) toast(`Only ${stats.days} days found. Export a full year for the best wrap.`);
        startStory(stats, { handle: cleanHandle($('#handle').value) });
      } catch (err) { console.error(err); toast(err.message || 'Couldn’t read that file.'); }
    };
    reader.onerror = () => toast('Couldn’t read that file.');
    reader.readAsText(file);
  }

  $('#pick-btn').onclick = () => $('#file-input').click();
  $('#file-input').onchange = e => { handleFile(e.target.files[0]); e.target.value = ''; };
  $('#drop-form').onsubmit = e => { e.preventDefault(); $('#file-input').click(); };

  let dragDepth = 0;
  const isFileDrag = e => [...(e.dataTransfer?.types || [])].includes('Files');
  document.addEventListener('dragenter', e => { if (!isFileDrag(e) || !$('#landing').classList.contains('active')) return; dragDepth++; document.body.classList.add('dragging'); });
  document.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) document.body.classList.remove('dragging'); });
  document.addEventListener('dragover', e => { if (isFileDrag(e)) e.preventDefault(); });
  document.addEventListener('drop', e => {
    if (!isFileDrag(e)) return;
    e.preventDefault(); dragDepth = 0; document.body.classList.remove('dragging');
    if ($('#landing').classList.contains('active')) handleFile(e.dataTransfer.files[0]);
  });

  /* demo data */
  function demoCSV() {
    let seed = 42; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const lines = ['Date,Impressions,Likes,Engagements,Bookmarks,Shares,New follows,Unfollows,Replies,Reposts,Profile visits,Create Post'];
    const now = new Date(); const year = now.getMonth() === 0 && now.getDate() < 15 ? now.getFullYear() - 1 : now.getFullYear();
    const end = year < now.getFullYear() ? new Date(year, 11, 31) : now;
    for (let d = new Date(year, 0, 1); d <= end; d.setDate(d.getDate() + 1)) {
      const day = (d - new Date(year, 0, 1)) / 864e5;
      const posts = rnd() < 0.72 ? 1 + Math.floor(rnd() * 5) : 0;
      let imp = (600 + day * 14) * (0.45 + rnd()) * (posts ? 1 + posts * 0.2 : 0.3);
      if (rnd() < 0.02) imp *= 10 + rnd() * 40;
      imp = Math.round(imp);
      const likes = Math.round(imp * (0.012 + rnd() * 0.02)), replies = Math.round(likes * (0.12 + rnd() * 0.15));
      const reposts = Math.round(likes * 0.08), bm = Math.round(likes * (0.05 + rnd() * 0.15));
      const follows = Math.round(imp / 700 + rnd() * 4), unf = Math.round(rnd() * 3);
      lines.push([`"${WD[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}"`, imp, likes,
        likes + replies + reposts + bm, bm, Math.round(rnd() * 2), follows, unf, replies, reposts, Math.round(imp / 120), posts].join(','));
    }
    return lines.join('\n');
  }
  $('#demo-btn').onclick = () => {
    const handle = cleanHandle($('#handle').value);
    startStory(computeStats(readRows(demoCSV())), { handle: handle || 'demo' }, handle);
  };

  /* landing decoration */
  (function deco() {
    const g = $('#deco-grid'); if (!g) return;
    let h = '';
    for (let i = 0; i < 48; i++) {
      const r = Math.random();
      const c = r < 0.3 ? '' : r < 0.5 ? 'l1' : r < 0.68 ? 'l2' : r < 0.84 ? 'l3' : r < 0.97 ? 'l4' : 'lp';
      h += `<i class="${c}" style="animation-delay:${(i % 8) * 0.04 + Math.floor(i / 8) * 0.06}s"></i>`;
    }
    g.innerHTML = h;
  })();

  window.addEventListener('resize', () => {
    if (!$('#story').classList.contains('active')) return;
    fitAll($('#slides'));
    if ($('.slide.final.active')) prepareShareFile();
  });
})();
