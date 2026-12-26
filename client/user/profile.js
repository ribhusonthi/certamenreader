import { avatarHTML } from '../utilities/avatar.js';
import { createChart } from './stats/line-chart.js';
import { clearLoadingTimer, initSegmented, renderLoadError, renderLoading } from '../utilities/motion.js';
import { escapeHTML, formatAnswerline } from '../utilities/strings.js';

const FIRST_SHOWN = 5;

const root = document.getElementById('profile-root');
const slug = decodeURIComponent(location.pathname.split('/').filter(Boolean).pop() || '');

const number = n => n.toLocaleString();
const percent = n => `${(100 * n).toFixed(1)}%`;
const plain = text => String(text || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
// An answer on one line, without its [directions] and {} marks.
const title = answer => plain(plain(answer).replace(/\[[^\]]*\]/g, '').replace(/[{}]/g, '').replace(/\/\/+/g, '/'));
const longDate = date => new Date(date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const noon = day => `${day}T12:00:00`; // so a day stays itself in every time zone
const catBadge = category => `<span class="cat-badge" data-cat="${escapeHTML(category)}">${escapeHTML(category)}</span>`;

// ── Badges ──────────────────────────────────────────────────────────────

const TIERS = ['', 'bronze', 'silver', 'gold'];
const ICONS = {
  buzzes: '<path d="M6 20V9a6 6 0 0 1 12 0v11M6 14h12M12 3V1.5M12 14v6"/>',
  best: '<path d="M13 2 5 13.5h6L10 22l9-12h-6.5z"/>',
  rare: '<path d="M7 4h10l4 5.5L12 21 3 9.5zM3 9.5h18M9.5 9.5 12 21l2.5-11.5L12 4z"/>',
  rounded: '<circle cx="12" cy="12" r="9"/><path d="M12 3v9l8.5 3M12 12l-6 6.7"/>',
  streak: '<path d="M12 22c4 0 7-2.8 7-6.8 0-4.700-4-6.200-4.500-11.200C11 6 9.500 8.500 10 11.500 8.500 11 8 9.500 8 8.500 6 10.500 5 12.800 5 15.200 5 19.200 8 22 12 22z"/>',
  boni: '<path d="M12 3 3 8l9 5 9-5zM3 12.500l9 5 9-5M3 17l9 5 9-5"/>',
  mods: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  Mythology: '<path d="M12 2v20M5 3v5a7 7 0 0 0 14 0V3M3 5l2-2 2 2M10 4l2-2 2 2M17 5l2-2 2 2"/>',
  'Roman History': '<path d="M3 9 12 3l9 6zM5 9v9M10 9v9M14 9v9M19 9v9M3 21h18M4 18h16"/>',
  'Latin Literature': '<path d="M12 6c-2-1.500-5-2-9-2v14c4 0 7 .5 9 2 2-1.500 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14"/>',
  Language: '<path d="M4 20 11 4h2l7 16M7 14h10M2.500 20h4M17 20h4.500"/>',
  Culture: '<path d="M9 3h6M10 3v3c-3 1.500-5 4-5 7 0 4 3 6 5 8h4c2-2 5-4 5-8 0-3-2-5.500-5-7V3M10 6C7 5 5 6.500 5.500 10M14 6c3-1 5 .5 4.500 4M9 21h6"/>'
};

const renderBadge = ({ id, name, text, tier }) => `
          <li class="profile-badge" data-tier="${tier}">
            <span class="profile-badge__coin"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id] ?? ''}</svg></span>
            <span><b>${escapeHTML(name)}</b><small>${escapeHTML(text)}</small><span class="visually-hidden">, ${TIERS[tier]}</span></span>
          </li>`;

// ── Header ──────────────────────────────────────────────────────────────

function renderHeader ({ user, stats, history, rankHistory, clues, categories, badges }) {
  // The strip takes the color of the category they like, or else do best in.
  const best = categories.reduce((a, b) => (b.pp > a.pp ? b : a));
  const color = user.favoriteCategory || (best.pp > 0 ? best.category : '');
  const list = [
    ['Correct buzzes', number(stats.correctBuzzes)],
    ['Accuracy', stats.accuracy === null ? '—' : percent(stats.accuracy)],
    ['Average celerity', stats.correctBuzzes ? stats.avgCelerity.toFixed(3) : '—'],
    ['Tossups heard', number(stats.seen)],
    ['Boni parts right', stats.boniHeard ? `${number(stats.boniRight)} of ${number(stats.boniHeard)}` : '—'],
    ['Longest daily streak', `${number(stats.streak)} ${stats.streak === 1 ? 'day' : 'days'}`],
    ['Highest PP', history.peak ? `<span title="${escapeHTML(longDate(noon(history.peak.day)))}">${number(history.peak.pp)}</span>` : '—']
  ];
  const graph = history.peak
    ? `
          <div class="m-segmented profile-graph-tabs" id="graph-tabs" role="tablist" aria-label="Graph">
            ${rankHistory.length ? '<button type="button" role="tab" class="m-segmented__btn is-active" data-value="rank" aria-selected="true">Rank</button>' : ''}
            <button type="button" role="tab" class="m-segmented__btn${rankHistory.length ? '' : ' is-active'}" data-value="pp" aria-selected="${!rankHistory.length}">PP</button>
          </div>
          <div class="profile-graph"><canvas id="profile-chart" role="img"></canvas></div>`
    : '<p class="profile-none">No PP yet.</p>';

  return `
      <section class="profile-card">
        <div class="profile-cover" data-cat="${escapeHTML(color)}"></div>
        <div class="profile-id">
          <span class="profile-portrait" data-cat="${escapeHTML(color)}">${avatarHTML('profile-avatar', user.username, user.picture)}</span>
          <div class="profile-who">
            <h1 class="profile-name">${escapeHTML(user.username)}</h1>
            <div class="profile-facts">
              ${user.joined ? `<span>Joined ${escapeHTML(new Date(user.joined).toLocaleDateString(undefined, { year: 'numeric', month: 'short' }))}</span>` : ''}
              ${user.favoriteCategory ? `<span>Favorite category ${catBadge(user.favoriteCategory)}</span>` : ''}
            </div>
          </div>
          ${user.isViewer ? '<a class="btn btn-sm btn-outline-secondary" href="/settings">Edit profile</a>' : ''}
        </div>
        ${badges.length ? `<ul class="profile-badges" aria-label="Badges">${badges.map(renderBadge).join('')}</ul>` : ''}
        <div class="profile-body">
          <div class="profile-standing">
            <div class="profile-big">
              <div><span>Rank</span><b>${stats.rank ? `#${number(stats.rank)}` : '—'}</b></div>
              <div><span>PP</span><b class="is-pp">${number(stats.totalPP)}</b></div>
            </div>${graph}
          </div>
          <div class="profile-side">
            <dl class="profile-list">${list.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
            <p class="profile-clues-title">Correct buzzes by clue difficulty</p>
            <dl class="profile-clues">
              ${Object.entries(clues).map(([label, n]) => `<div data-clue="${label}"><dt>${label}</dt><dd>${number(n)}</dd></div>`).join('')}
            </dl>
          </div>
        </div>
      </section>`;
}

function drawGraph ({ history, rankHistory, stats }) {
  const canvas = document.getElementById('profile-chart');
  if (!canvas) return;
  // The graph library comes from another site; without it the numbers still show.
  if (!window.Chart) {
    canvas.parentElement.remove();
    document.getElementById('graph-tabs').remove();
    return;
  }
  let chart;
  const show = which => {
    chart?.destroy();
    const isRank = which === 'rank';
    const days = isRank ? rankHistory : history.days;
    chart = createChart(isRank
      ? { id: canvas.id, series: [{ label: 'Rank' }], rank: rankHistory.map(d => d.rank), format: n => `#${number(n)}` }
      : { id: canvas.id, series: [{ label: 'Total PP' }] });
    chart.data.labels = days.map(d => d.day);
    chart.data.datasets[0].data = days.map(d => (isRank ? d.rank : d.pp));
    chart.update();
    canvas.setAttribute('aria-label', isRank
      ? `Rank by day over the last year. Now ${stats.rank}.`
      : `Total PP by day. Now ${number(stats.totalPP)}, highest ${number(history.peak.pp)} on ${longDate(noon(history.peak.day))}.`);
  };
  show(rankHistory.length ? 'rank' : 'pp');
  initSegmented(document.getElementById('graph-tabs'), show);
}

// ── Best buzzes ─────────────────────────────────────────────────────────

function renderBuzz (b, i) {
  const from = b.privateRedacted
    ? ['Private uploaded set']
    : [b.setName, b.packetName, b.questionNumber != null && `#${b.questionNumber}`].filter(Boolean);
  const row = `
            <span class="profile-buzz__main">
              <b>${b.privateRedacted ? 'Hidden question' : escapeHTML(title(b.answerText) || '—')}</b>
              <small>${from.map(escapeHTML).join(' · ')}<time datetime="${escapeHTML(b.recordedAt)}">${escapeHTML(longDate(b.recordedAt))}</time></small>
            </span>
            <span class="profile-buzz__how">
              ${(b.mods ?? []).map(m => `<span class="profile-mod" title="${escapeHTML(m.name)}">${escapeHTML(m.short)}</span>`).join('')}
              ${b.clue ? `<span class="profile-clue" data-clue="${b.clue}">${b.clue}</span>` : ''}
            </span>
            <span class="profile-buzz__pp"><b>${number(b.pp)}<small> pp</small></b><small title="Each buzz after the best counts 5% less">counts ${number(b.weightedPP)}</small></span>`;
  const attributes = `class="profile-buzz" data-cat="${escapeHTML(b.category ?? '')}"${i >= FIRST_SHOWN ? ' hidden' : ''}`;
  if (b.privateRedacted) return `<li ${attributes}><div class="profile-buzz__row">${row}</div></li>`;
  return `
        <li ${attributes}>
          <details>
            <summary class="profile-buzz__row">${row}</summary>
            <div class="profile-buzz__question">
              <p>${escapeHTML(plain(b.questionText))}</p>
              <p><b>${formatAnswerline(escapeHTML(plain(b.answerText)))}</b></p>
              <p class="profile-buzz__more">${b.category ? catBadge(b.category) : ''}<span>Celerity ${(b.celerity ?? 0).toFixed(2)}</span></p>
            </div>
          </details>
        </li>`;
}

const renderBuzzes = buzzes => `
      <section class="profile-section">
        <h2>Best buzzes</h2>
        ${buzzes.length ? `<ol class="profile-buzzes">${buzzes.map(renderBuzz).join('')}</ol>` : '<p class="profile-none">No correct buzzes yet.</p>'}
        ${buzzes.length > FIRST_SHOWN ? '<button type="button" class="btn btn-sm btn-outline-secondary profile-more" id="more-buzzes">Show more</button>' : ''}
      </section>`;

// ── Categories and months ───────────────────────────────────────────────

function renderCategories (categories) {
  const top = Math.max(...categories.map(c => c.pp), 1);
  return `
        <section class="profile-section">
          <h2>Categories</h2>
          <ul class="profile-cats">${categories.map(({ category, pp, buzzes, rank }) => `
            <li>
              ${catBadge(category)}
              <span class="profile-cat__rank">${rank ? `#${number(rank)}` : '—'}</span>
              <span class="profile-cat__pp" title="${number(buzzes)} correct ${buzzes === 1 ? 'buzz' : 'buzzes'}">${number(pp)}<small> pp</small></span>
              <span class="profile-cat__track"><span data-cat="${escapeHTML(category)}" style="width:${(100 * pp / top).toFixed(1)}%"></span></span>
            </li>`).join('')}
          </ul>
        </section>`;
}

function renderMonths (all) {
  const months = all.slice(-12);
  const top = Math.max(...months.map(m => m.heard));
  const name = (month, options) => new Date(`${month}-15T12:00:00`).toLocaleDateString(undefined, options);
  return `
        <section class="profile-section">
          <h2>Tossups by month</h2>
          <ol class="profile-months">${months.map(({ month, heard }) => `
            <li aria-label="${escapeHTML(name(month, { month: 'long', year: 'numeric' }))}: ${number(heard)}">
              <b>${number(heard)}</b><i style="height:${(100 * heard / top).toFixed(1)}%"></i><span>${escapeHTML(name(month, { month: 'short' }))}</span>
            </li>`).join('')}
          </ol>
        </section>`;
}

// ── Page ────────────────────────────────────────────────────────────────

async function loadProfile () {
  renderLoading(root, 'profile', 4);
  try {
    const resp = await fetch(`/auth/profile/${encodeURIComponent(slug)}`);
    clearLoadingTimer(root);

    if (resp.status === 404) {
      root.innerHTML = `
        <header class="c-page-head">
          <h1>Player not found</h1>
          <p>No player named <em>${escapeHTML(slug)}</em> exists on CertamenReader.</p>
        </header>
        <a class="btn btn-sm btn-outline-secondary" href="/leaderboards">Leaderboards</a>
      `;
      return;
    }
    if (!resp.ok) throw new Error(`profile ${resp.status}`);

    const profile = await resp.json();
    document.title = `${profile.user.username} — Profile — Certamen Reader`;
    root.innerHTML = `${renderHeader(profile)}${renderBuzzes(profile.topBuzzes)}
      <div class="profile-pair">${renderCategories(profile.categories)}${profile.months.length ? renderMonths(profile.months) : ''}</div>`;
    drawGraph(profile);

    const more = document.getElementById('more-buzzes');
    more?.addEventListener('click', () => {
      const hidden = [...root.querySelectorAll('.profile-buzz[hidden]')];
      hidden.forEach(el => { el.hidden = false; });
      more.remove();
      hidden[0]?.querySelector('summary')?.focus();
    });
  } catch (_err) {
    renderLoadError(root, {
      title: 'Could not load profile',
      message: 'Check your connection and try again.',
      onRetry: loadProfile
    });
  }
}

loadProfile();
