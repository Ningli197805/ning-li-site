const path = window.location.pathname;
const isEnglish = path === '/en/' || path.startsWith('/en/');
const text = {
  zh: {
    chapters: '章节',
    reading: (count, minutes) => `${count} 个章节 · 预计阅读 ${minutes} 分钟`,
    contents: '章节导览',
    top: '顶部',
    back: '返回列表',
    all: '全部',
    major: '世界大满贯八星',
    sub315: 'Sub-3:15',
    story: '含游记',
    year: '年份',
    yearAll: '全部年份',
    shown: (shown, total) => `显示 ${shown} / ${total} 场`,
    completed: '已完赛',
    planned: '计划赛事',
    plannedBadge: '计划',
    close: '关闭大图',
    prev: '上一张',
    next: '下一张',
    album: '图片',
  },
  en: {
    chapters: 'Chapters',
    reading: (count, minutes) => `${count} sections · ${minutes} min read`,
    contents: 'Chapter guide',
    top: 'Top',
    back: 'Back',
    all: 'All',
    major: 'Eight-star Major series',
    sub315: 'Sub-3:15',
    story: 'Race story',
    year: 'Year',
    yearAll: 'All years',
    shown: (shown, total) => `Showing ${shown} / ${total} races`,
    completed: 'Completed',
    planned: 'Planned',
    plannedBadge: 'Planned',
    close: 'Close image',
    prev: 'Previous image',
    next: 'Next image',
    album: 'Image',
  },
}[isEnglish ? 'en' : 'zh'];

const ready = callback => {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', callback, { once: true });
  else callback();
};

function lightbox() {
  document.querySelectorAll('img[loading="lazy"]').forEach(image => {
    image.addEventListener('error', () => image.closest('picture, figure, span, a')?.setAttribute('data-image-failed', ''), { once: true });
  });

  const allLinks = [...document.querySelectorAll('[data-lightbox-link], a.m-zoom[href], .art-frame[href], .photo-tile[href]')]
    .filter(link => /\.(?:avif|gif|jpe?g|png|webp)(?:[?#].*)?$/i.test(link.getAttribute('href') || ''));
  if (!allLinks.length) return;
  const links = [];
  const indexBySource = new Map();
  allLinks.forEach(link => {
    const source = link.dataset.original || link.href;
    if (!indexBySource.has(source)) {
      indexBySource.set(source, links.length);
      links.push(link);
    }
  });

  let dialog = document.querySelector('dialog[data-lightbox]');
  const existingScript = Boolean(dialog);
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.className = 'lightbox';
    dialog.dataset.lightbox = '';
    dialog.setAttribute('aria-label', isEnglish ? 'Image viewer' : '图片查看器');
    dialog.innerHTML = `
      <div class="lightbox__bar">
        <button class="lightbox__control" type="button" data-lightbox-close aria-label="${text.close}">×</button>
      </div>
      <img class="lightbox__image" data-lightbox-image src="" alt="">
      <div class="lightbox__caption" data-lightbox-caption></div>
      <div class="lightbox__nav">
        <button class="lightbox__control" type="button" data-lightbox-prev aria-label="${text.prev}">‹</button>
        <span class="lightbox__count" data-lightbox-count></span>
        <button class="lightbox__control" type="button" data-lightbox-next aria-label="${text.next}">›</button>
      </div>`;
    document.body.append(dialog);
  }

  const caption = dialog.querySelector('[data-lightbox-caption]');
  const count = dialog.querySelector('[data-lightbox-count]');
  const image = dialog.querySelector('[data-lightbox-image]');

  if (!existingScript) {
    let index = 0;
    const paint = nextIndex => {
      index = (nextIndex + links.length) % links.length;
      const link = links[index];
      const source = link.dataset.original || link.href;
      const picture = link.querySelector('img');
      const title = link.dataset.lightboxTitle || picture?.alt || link.getAttribute('aria-label') || `${text.album} ${index + 1}`;
      const meta = link.dataset.lightboxMeta || '';
      image.src = source;
      image.alt = title;
      if (caption) {
        caption.innerHTML = '';
        const strong = document.createElement('strong');
        strong.textContent = title;
        const span = document.createElement('span');
        span.textContent = meta;
        caption.append(strong, span);
        caption.hidden = !title && !meta;
      }
      if (count) count.textContent = `${index + 1} / ${links.length}`;
    };
    const open = indexToOpen => {
      paint(indexToOpen);
      document.body.classList.add('lightbox-open');
      dialog.showModal();
    };
    allLinks.forEach(link => link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      open(indexBySource.get(link.dataset.original || link.href) || 0);
    }));
    dialog.querySelector('[data-lightbox-close]')?.addEventListener('click', () => dialog.close());
    dialog.querySelector('[data-lightbox-prev]')?.addEventListener('click', () => paint(index - 1));
    dialog.querySelector('[data-lightbox-next]')?.addEventListener('click', () => paint(index + 1));
    dialog.addEventListener('close', () => document.body.classList.remove('lightbox-open'));
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft') paint(index - 1);
      if (event.key === 'ArrowRight') paint(index + 1);
    });
    dialog.__paint = paint;
    dialog.__index = () => index;
  } else {
    const syncBodyLock = () => document.body.classList.toggle('lightbox-open', dialog.open);
    new MutationObserver(syncBodyLock).observe(dialog, { attributes: true, attributeFilter: ['open'] });
    syncBodyLock();
  }

  // Existing race-story dialogs receive the same touch navigation and safe-area behaviour.
  let startX = null;
  dialog.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') startX = event.clientX;
  }, { passive: true });
  dialog.addEventListener('pointerup', event => {
    if (startX === null || event.pointerType !== 'touch') return;
    const distance = event.clientX - startX;
    startX = null;
    if (Math.abs(distance) < 42) return;
    if (existingScript) {
      (distance > 0 ? dialog.querySelector('[data-lightbox-prev]') : dialog.querySelector('[data-lightbox-next]'))?.click();
    } else {
      dialog.__paint(dialog.__index() + (distance > 0 ? -1 : 1));
    }
  }, { passive: true });
}

function readingAids() {
  const isLongForm =
    /(?:\/en)?\/marathon\/(?:go21-2026|ten-years)\//.test(path) ||
    /\/father\//.test(path);
  if (!isLongForm || document.querySelector('.chapter-pills')) return;

  const container =
    document.querySelector('.memoir-body') ||
    document.querySelector('.go21-story') ||
    document.querySelector('main');
  if (!container) return;

  const headings = [...container.querySelectorAll('h2')].filter(heading => heading.textContent.trim());
  headings.forEach((heading, index) => {
    if (!heading.id) heading.id = `section-${index + 1}`;
  });
  if (!headings.length) return;

  const plain = container.textContent.replace(/\s+/g, ' ').trim();
  const minutes = isEnglish
    ? Math.max(1, Math.round((plain.match(/[A-Za-z0-9’'–-]+/g) || []).length / 220))
    : Math.max(1, Math.round((plain.match(/[\u3400-\u9fff]/g) || []).length / 500));

  const heroCopy =
    document.querySelector('.hero__text') ||
    document.querySelector('.hero-text');
  if (heroCopy && !heroCopy.querySelector('.reading-meta')) {
    const meta = document.createElement('p');
    meta.className = 'reading-meta';
    meta.innerHTML = `<span>${text.reading(headings.length, minutes)}</span><a href="#chapter-guide">${text.contents}</a>`;
    const anchor = heroCopy.querySelector('.hero__lead') || heroCopy.querySelector('h1');
    anchor?.after(meta);
  }

  const nav = document.createElement('nav');
  nav.id = 'chapter-guide';
  nav.className = 'chapter-pills';
  nav.setAttribute('aria-label', text.contents);
  nav.innerHTML = `<span class="chapter-pills__label">${text.chapters}</span><ul class="chapter-pills__list"></ul>`;
  const list = nav.querySelector('ul');
  headings.forEach(heading => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = `#${heading.id}`;
    link.textContent = heading.textContent.trim();
    item.append(link);
    list.append(item);
  });
  const hero = document.querySelector('main .hero, main .sport-hero');
  (hero || container).after(nav);

  const actions = document.createElement('div');
  actions.className = 'reading-actions';
  const parent = /\/father\//.test(path) ? (isEnglish ? '/en/' : '/') : (isEnglish ? '/en/marathon/' : '/marathon/');
  actions.innerHTML = `
    <a href="#top" aria-label="${text.top}">↑ ${text.top}</a>
    <a href="${parent}" aria-label="${text.back}">← <span class="reading-action__long">${text.back}</span></a>`;
  document.body.append(actions);
  const syncActions = () => actions.classList.toggle('is-visible', window.scrollY > Math.min(520, innerHeight * 0.62));
  addEventListener('scroll', syncActions, { passive: true });
  syncActions();

  if ('IntersectionObserver' in window) {
    const linksById = new Map([...list.querySelectorAll('a')].map(link => [link.hash.slice(1), link]));
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (!visible) return;
      linksById.forEach(link => link.removeAttribute('aria-current'));
      linksById.get(visible.target.id)?.setAttribute('aria-current', 'location');
    }, { rootMargin: '-25% 0px -62% 0px', threshold: [0, 1] });
    headings.forEach(heading => observer.observe(heading));
  }
}

function recordFilters() {
  const table = document.querySelector('.records-table');
  if (!table) return;
  const rows = [...table.querySelectorAll('tbody tr')];
  if (!rows.length) return;

  rows.forEach(row => {
    const time = row.querySelector('.record-time')?.textContent.trim() || '';
    const race = row.querySelector('.record-race')?.textContent || '';
    const note = row.querySelector('.record-note')?.textContent || '';
    const date = row.querySelector('time')?.getAttribute('datetime') || '';
    const match = time.match(/^(\d+):(\d{2}):(\d{2})$/);
    const seconds = match ? (+match[1]) * 3600 + (+match[2]) * 60 + (+match[3]) : null;
    row.dataset.status = time === '—' || time === '-' ? 'planned' : 'completed';
    row.dataset.year = date.slice(0, 4);
    row.dataset.major = /大满贯|World Marathon Major|\bstar\b/i.test(note + race) ? 'true' : 'false';
    row.dataset.sub315 = seconds !== null && seconds <= 3 * 3600 + 15 * 60 ? 'true' : 'false';
    row.dataset.story = row.querySelector('.record-race a') ? 'true' : 'false';
    if (row.dataset.status === 'planned') {
      row.classList.add('is-planned');
      const dateCell = row.querySelector('.record-date');
      if (dateCell && !dateCell.querySelector('.record-status')) {
        const badge = document.createElement('span');
        badge.className = 'record-status';
        badge.textContent = text.plannedBadge;
        dateCell.append(badge);
      }
    }
  });

  const years = [...new Set(rows.map(row => row.dataset.year).filter(Boolean))].sort((a, b) => b.localeCompare(a));
  const panel = document.createElement('div');
  panel.className = 'records-filter';
  panel.innerHTML = `
    <div class="records-filter__row" role="group" aria-label="${isEnglish ? 'Filter races' : '筛选赛事'}">
      <button class="records-filter__button" type="button" data-record-filter="all" aria-pressed="true">${text.all}</button>
      <button class="records-filter__button" type="button" data-record-filter="major" aria-pressed="false">${text.major}</button>
      <button class="records-filter__button" type="button" data-record-filter="sub315" aria-pressed="false">${text.sub315}</button>
      <button class="records-filter__button" type="button" data-record-filter="story" aria-pressed="false">${text.story}</button>
      <label>${text.year}<select data-record-year><option value="all">${text.yearAll}</option>${years.map(year => `<option value="${year}">${year}</option>`).join('')}</select></label>
    </div>
    <div class="records-filter__meta">
      <span data-record-count aria-live="polite">${text.shown(rows.length, rows.length)}</span>
      <span class="records-filter__legend"><span><i></i>${text.completed}</span><span class="is-planned"><i></i>${text.planned}</span></span>
    </div>`;
  table.before(panel);

  let filter = 'all';
  const select = panel.querySelector('[data-record-year]');
  const count = panel.querySelector('[data-record-count]');
  const apply = () => {
    let shown = 0;
    rows.forEach(row => {
      const category = filter === 'all' || row.dataset[filter] === 'true';
      const year = select.value === 'all' || row.dataset.year === select.value;
      row.hidden = !(category && year);
      if (!row.hidden) shown++;
    });
    count.textContent = text.shown(shown, rows.length);
  };
  panel.querySelectorAll('[data-record-filter]').forEach(button => button.addEventListener('click', () => {
    filter = button.dataset.recordFilter;
    panel.querySelectorAll('[data-record-filter]').forEach(other => other.setAttribute('aria-pressed', String(other === button)));
    apply();
  }));
  select.addEventListener('change', apply);
}

function videoPolicy() {
  document.querySelectorAll('video').forEach(video => {
    video.setAttribute('preload', 'none');
    if (!video.getAttribute('poster') && video.querySelector('source')?.getAttribute('src')) {
      video.dataset.lazyVideo = '';
    }
  });
}

async function copyText(value) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return;
    } catch (error) {
      console.warn('site.js: clipboard', error);
    }
  }
  const field = document.createElement('textarea');
  field.value = value;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.left = '-9999px';
  document.body.append(field);
  field.select();
  const copied = document.execCommand('copy');
  field.remove();
  if (!copied) throw new Error('copy failed');
}

function contactActions() {
  const copied = isEnglish ? 'Copied' : '已复制';
  document.querySelectorAll('[data-copy]').forEach(button => {
    const original = button.textContent;
    button.addEventListener('click', async () => {
      try {
        await copyText(button.dataset.copy);
        button.textContent = copied;
        window.setTimeout(() => { button.textContent = original; }, 1600);
      } catch (error) {
        console.warn('site.js: copy', error);
        button.textContent = isEnglish ? 'Copy manually' : '请手动复制';
        window.setTimeout(() => { button.textContent = original; }, 1600);
      }
    });
  });

  if (document.querySelector('.contact-dock') || document.body.classList.contains('no-contact-dock')) return;
  const dock = document.createElement('nav');
  dock.className = 'contact-dock';
  dock.setAttribute('aria-label', isEnglish ? 'Contact Ning Li' : '联系厉宁');
  dock.innerHTML = isEnglish
    ? '<a href="mailto:lining78@sina.com">Email</a><button type="button" data-copy="1602204695">Copy WeChat</button>'
    : '<a href="mailto:lining78@sina.com">发邮件</a><button type="button" data-copy="1602204695">复制微信</button>';
  document.body.append(dock);
  dock.querySelectorAll('[data-copy]').forEach(button => {
    const original = button.textContent;
    button.addEventListener('click', async () => {
      try {
        await copyText(button.dataset.copy);
        button.textContent = copied;
        window.setTimeout(() => { button.textContent = original; }, 1600);
      } catch (error) {
        console.warn('site.js: copy', error);
        button.textContent = isEnglish ? 'Copy manually' : '请手动复制';
        window.setTimeout(() => { button.textContent = original; }, 1600);
      }
    });
  });
}

ready(() => {
  videoPolicy();
  try { recordFilters(); } catch (error) { console.warn('site.js: record filters', error); }
  try { readingAids(); } catch (error) { console.warn('site.js: reading aids', error); }
  try { lightbox(); } catch (error) { console.warn('site.js: lightbox', error); }
  try { contactActions(); } catch (error) { console.warn('site.js: contact actions', error); }
});
