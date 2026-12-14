/**
 * Application entry point for filispeen.github.io.
 * Wires the ASCII wave shader, bilingual UI, filterable TUI catalog,
 * keyboard navigation, native <dialog> details modal, and URL hash deep-links.
 */

import { SITE_CONFIG, applyAccentTokens } from './config.js';
import { detectInitialLang, persistLang, getDict } from './i18n.js';
import {
  PROJECTS,
  PROJECT_CATEGORIES,
  filterProjects,
  getProjectById,
} from './projects.js';
import { createAsciiWaveRenderer } from './shader.js';

const state = {
  lang: detectInitialLang(),
  category: 'all',
  query: '',
  selectedIndex: 0,
  filtered: [...PROJECTS],
  activeProjectId: null,
  diagramView: 'preview', // 'preview' | 'arch'
};

// DOM references
const els = {
  canvas: document.getElementById('wave-canvas'),
  brandLink: document.getElementById('brand-link'),
  hudStats: document.getElementById('hud-stats'),
  langSwitch: document.getElementById('lang-switch'),
  langButtons: Array.from(document.querySelectorAll('.lang-btn')),

  heroCardLabel: document.getElementById('hero-card-label'),
  heroPrompt: document.getElementById('hero-prompt'),
  heroHandle: document.getElementById('hero-handle'),
  heroRole: document.getElementById('hero-role'),
  heroBio: document.getElementById('hero-bio'),
  heroPrimaryCtaText: document.getElementById('hero-primary-cta-text'),
  heroProjectCount: document.getElementById('hero-project-count'),
  heroSecondaryCtaText: document.getElementById('hero-secondary-cta-text'),
  hintNav: document.getElementById('hint-nav'),
  hintOpen: document.getElementById('hint-open'),
  hintSearch: document.getElementById('hint-search'),
  hintWaves: document.getElementById('hint-waves'),

  projectsSectionLabel: document.getElementById('projects-section-label'),
  projectsHeading: document.getElementById('projects-heading'),
  projectsSubtitle: document.getElementById('projects-subtitle'),
  projectsCounter: document.getElementById('projects-counter'),
  categoryTabs: document.getElementById('category-tabs'),
  searchLabel: document.getElementById('search-label'),
  searchInput: document.getElementById('project-search'),
  searchClear: document.getElementById('search-clear'),
  colIndex: document.getElementById('col-index'),
  colProject: document.getElementById('col-project'),
  colStack: document.getElementById('col-stack'),
  colStatus: document.getElementById('col-status'),
  projectList: document.getElementById('project-list'),
  projectsEmpty: document.getElementById('projects-empty'),
  emptyTitle: document.getElementById('empty-title'),
  emptyBody: document.getElementById('empty-body'),
  emptyReset: document.getElementById('empty-reset'),

  footerBuilt: document.getElementById('footer-built'),

  dialog: document.getElementById('project-dialog'),
  dialogTitle: document.getElementById('dialog-title'),
  dialogMeta: document.getElementById('dialog-meta'),
  dialogClose: document.getElementById('dialog-close'),
  tabPreview: document.getElementById('tab-preview'),
  tabArch: document.getElementById('tab-arch'),
  dialogSlug: document.getElementById('dialog-slug'),
  dialogAscii: document.getElementById('dialog-ascii'),
  dialogDesc: document.getElementById('dialog-desc'),
  dialogHighlightsTitle: document.getElementById('dialog-highlights-title'),
  dialogHighlights: document.getElementById('dialog-highlights'),
  dialogStackTitle: document.getElementById('dialog-stack-title'),
  dialogStack: document.getElementById('dialog-stack'),
  dialogLinksTitle: document.getElementById('dialog-links-title'),
  dialogLinks: document.getElementById('dialog-links'),
  dialogPrev: document.getElementById('dialog-prev'),
  dialogPrevText: document.getElementById('dialog-prev-text'),
  dialogNext: document.getElementById('dialog-next'),
  dialogNextText: document.getElementById('dialog-next-text'),
  dialogPosition: document.getElementById('dialog-position'),
};

function safeReplaceHash(hash) {
  try {
    if (window.location.hash !== hash) {
      window.history.replaceState(null, '', hash);
    }
  } catch {
    // Ignore history API errors in restricted contexts
  }
}

function parseProjectHash(rawHash) {
  const match = /^#project\/([a-z0-9-]+)$/i.exec(String(rawHash || '').trim());
  return match ? match[1].toLowerCase() : null;
}

function updateStatsHud({ mode, cols, rows, fps }) {
  if (!els.hudStats) return;
  if (!SITE_CONFIG.showStats) {
    els.hudStats.hidden = true;
    return;
  }
  els.hudStats.hidden = false;
  const fpsStr = fps > 0 ? `${fps} FPS` : 'STATIC';
  els.hudStats.textContent = `${mode} // ${cols}×${rows} // ${fpsStr}`;
}

function renderStaticCopy() {
  const dict = getDict(state.lang);

  document.documentElement.lang = state.lang;
  document.title = dict.meta.title;
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute('content', dict.meta.description);

  els.brandLink.setAttribute('aria-label', dict.nav.brandAria);
  els.langSwitch.setAttribute('aria-label', dict.nav.langSwitchAria);
  els.hudStats.setAttribute('aria-label', dict.nav.statsAria);

  for (const btn of els.langButtons) {
    const isCurrent = btn.dataset.lang === state.lang;
    btn.setAttribute('aria-pressed', String(isCurrent));
  }

  els.heroCardLabel.textContent = dict.hero.cardLabel;
  els.heroPrompt.textContent = dict.hero.prompt;
  els.heroHandle.textContent = dict.hero.handle;
  els.heroRole.textContent = dict.hero.role;
  els.heroBio.textContent = dict.hero.bio;
  els.heroPrimaryCtaText.textContent = dict.hero.primaryCta;
  els.heroProjectCount.textContent = `[${String(PROJECTS.length).padStart(2, '0')}]`;
  els.heroSecondaryCtaText.textContent = dict.hero.secondaryCta;

  els.hintNav.textContent = dict.hero.hints.nav;
  els.hintOpen.textContent = dict.hero.hints.open;
  els.hintSearch.textContent = dict.hero.hints.search;
  els.hintWaves.textContent = dict.hero.hints.waves;

  els.projectsSectionLabel.textContent = dict.projects.sectionLabel;
  els.projectsHeading.textContent = dict.projects.title;
  els.projectsSubtitle.textContent = dict.projects.subtitle;

  els.searchLabel.textContent = dict.projects.searchAria;
  els.searchInput.placeholder = dict.projects.searchPlaceholder;
  els.searchInput.setAttribute('aria-label', dict.projects.searchAria);
  els.searchClear.setAttribute('aria-label', dict.projects.searchClear);

  els.colIndex.textContent = dict.projects.colIndex;
  els.colProject.textContent = dict.projects.colProject;
  els.colStack.textContent = dict.projects.colStack;
  els.colStatus.textContent = dict.projects.colStatus;

  els.emptyTitle.textContent = dict.projects.emptyTitle;
  els.emptyBody.textContent = dict.projects.emptyBody;
  els.emptyReset.textContent = dict.projects.emptyReset;

  els.footerBuilt.textContent = dict.footer.built;

  els.dialogClose.textContent = dict.modal.close;
  els.dialogClose.setAttribute('aria-label', dict.modal.closeAria);
  els.tabPreview.textContent = dict.modal.tabPreview;
  els.tabArch.textContent = dict.modal.tabArch;
  els.dialogHighlightsTitle.textContent = dict.modal.highlightsTitle;
  els.dialogStackTitle.textContent = dict.modal.stackTitle;
  els.dialogLinksTitle.textContent = dict.modal.linksTitle;
  els.dialogPrevText.textContent = dict.modal.prev;
  els.dialogPrev.setAttribute('aria-label', dict.modal.prevAria);
  els.dialogNextText.textContent = dict.modal.next;
  els.dialogNext.setAttribute('aria-label', dict.modal.nextAria);
}

function renderCategoryTabs() {
  const dict = getDict(state.lang);
  els.categoryTabs.textContent = '';

  for (const cat of PROJECT_CATEGORIES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cat-tab';
    btn.setAttribute('role', 'tab');
    btn.dataset.category = cat;
    const isActive = state.category === cat;
    btn.setAttribute('aria-selected', String(isActive));
    btn.textContent = `[${dict.projects.categories[cat]}]`;
    btn.addEventListener('click', () => {
      if (state.category === cat) return;
      state.category = cat;
      state.selectedIndex = 0;
      renderCategoryTabs();
      refreshProjects();
    });
    els.categoryTabs.appendChild(btn);
  }
}

function refreshProjects() {
  const dict = getDict(state.lang);
  state.filtered = filterProjects({
    category: state.category,
    query: state.query,
    lang: state.lang,
  });

  if (state.selectedIndex >= state.filtered.length) {
    state.selectedIndex = Math.max(0, state.filtered.length - 1);
  }

  const shownStr = String(state.filtered.length).padStart(2, '0');
  const totalStr = String(PROJECTS.length).padStart(2, '0');
  els.projectsCounter.textContent = dict.projects.showing(shownStr, totalStr);
  els.searchClear.hidden = state.query.length === 0;

  els.projectList.textContent = '';

  if (state.filtered.length === 0) {
    els.projectsEmpty.hidden = false;
    return;
  }

  els.projectsEmpty.hidden = true;

  state.filtered.forEach((project, idx) => {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'project-row' + (idx === state.selectedIndex ? ' is-selected' : '');
    row.setAttribute('role', 'listitem');
    row.dataset.projectId = project.id;
    row.dataset.index = String(idx);
    row.setAttribute(
      'aria-label',
      `${project.name} — ${project.shortDesc[state.lang]} (${dict.projects.rowActionHint})`,
    );

    const idxEl = document.createElement('span');
    idxEl.className = 'row-index';
    idxEl.textContent = String(idx + 1).padStart(2, '0');

    const mainEl = document.createElement('span');
    mainEl.className = 'row-main';

    const titleLine = document.createElement('span');
    titleLine.className = 'row-title-line';

    const nameEl = document.createElement('span');
    nameEl.className = 'row-name';
    nameEl.textContent = project.name;

    const yearEl = document.createElement('span');
    yearEl.className = 'row-year';
    yearEl.textContent = project.year;

    titleLine.append(nameEl, yearEl);

    const descEl = document.createElement('span');
    descEl.className = 'row-desc';
    descEl.textContent = project.shortDesc[state.lang];

    mainEl.append(titleLine, descEl);

    const stackEl = document.createElement('span');
    stackEl.className = 'row-stack';
    stackEl.textContent = project.stack.join(' · ');

    const rightEl = document.createElement('span');
    rightEl.className = 'row-right';

    const statusEl = document.createElement('span');
    statusEl.className = 'row-status' + (project.status === 'ACTIVE' ? ' is-active' : '');
    statusEl.textContent = dict.projects.status[project.status] || project.status;

    const arrowEl = document.createElement('span');
    arrowEl.className = 'row-arrow';
    arrowEl.setAttribute('aria-hidden', 'true');
    arrowEl.textContent = '→';

    rightEl.append(statusEl, arrowEl);

    row.append(idxEl, mainEl, stackEl, rightEl);

    row.addEventListener('mouseenter', () => {
      setSelectedIndex(idx, false);
    });

    row.addEventListener('click', () => {
      setSelectedIndex(idx, false);
      openProjectModal(project.id);
    });

    els.projectList.appendChild(row);
  });
}

function setSelectedIndex(nextIndex, scrollIntoView = true) {
  if (state.filtered.length === 0) return;
  const clamped = Math.max(0, Math.min(state.filtered.length - 1, nextIndex));
  state.selectedIndex = clamped;

  const rows = els.projectList.querySelectorAll('.project-row');
  rows.forEach((row, idx) => {
    const active = idx === clamped;
    row.classList.toggle('is-selected', active);
    if (active && scrollIntoView) {
      row.scrollIntoView({ block: 'nearest' });
    }
  });
}

function getDialogNavigationList() {
  if (state.filtered.some((p) => p.id === state.activeProjectId)) {
    return state.filtered;
  }
  return PROJECTS;
}

function renderProjectDialog() {
  const project = getProjectById(state.activeProjectId);
  if (!project) return;
  const dict = getDict(state.lang);

  els.dialogTitle.textContent = project.name;
  els.dialogSlug.textContent = `#project/${project.id}`;

  els.dialogMeta.textContent = '';
  const statusSpan = document.createElement('span');
  statusSpan.className = project.status === 'ACTIVE' ? 'dialog-meta-accent' : '';
  statusSpan.textContent = dict.projects.status[project.status] || project.status;

  const sep1 = document.createElement('span');
  sep1.setAttribute('aria-hidden', 'true');
  sep1.textContent = '·';

  const catSpan = document.createElement('span');
  catSpan.textContent = dict.projects.categories[project.category] || project.category.toUpperCase();

  const sep2 = document.createElement('span');
  sep2.setAttribute('aria-hidden', 'true');
  sep2.textContent = '·';

  const yearSpan = document.createElement('span');
  yearSpan.textContent = project.year;

  els.dialogMeta.append(statusSpan, sep1, catSpan, sep2, yearSpan);

  const isPreview = state.diagramView === 'preview';
  els.tabPreview.setAttribute('aria-selected', String(isPreview));
  els.tabArch.setAttribute('aria-selected', String(!isPreview));
  els.dialogAscii.textContent = isPreview ? project.asciiBanner : project.asciiArch;

  els.dialogDesc.textContent = project.fullDesc[state.lang];

  els.dialogHighlights.textContent = '';
  for (const item of project.highlights[state.lang]) {
    const li = document.createElement('li');
    li.textContent = item;
    els.dialogHighlights.appendChild(li);
  }

  els.dialogStack.textContent = project.stack.join(' · ');

  els.dialogLinks.textContent = '';
  for (const link of project.links) {
    const a = document.createElement('a');
    a.className = 'dialog-ext-link';
    a.href = link.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = `${link.label[state.lang]} ↗`;
    els.dialogLinks.appendChild(a);
  }

  const navList = getDialogNavigationList();
  const currentIdx = navList.findIndex((p) => p.id === project.id);
  const pos = currentIdx >= 0 ? currentIdx + 1 : 1;
  els.dialogPosition.textContent = dict.modal.position(pos, navList.length);
  const canStep = navList.length > 1;
  els.dialogPrev.disabled = !canStep;
  els.dialogNext.disabled = !canStep;
}

function openProjectModal(projectId, { updateHash = true } = {}) {
  const project = getProjectById(projectId);
  if (!project) return;

  state.activeProjectId = project.id;
  state.diagramView = 'preview';
  renderProjectDialog();

  const matchIndex = state.filtered.findIndex((p) => p.id === project.id);
  if (matchIndex >= 0) {
    setSelectedIndex(matchIndex, false);
  }

  if (updateHash) {
    safeReplaceHash(`#project/${project.id}`);
  }

  if (!els.dialog.open) {
    els.dialog.showModal();
  }
}

function closeProjectModal({ updateHash = true } = {}) {
  state.activeProjectId = null;
  if (els.dialog.open) {
    els.dialog.close();
  }
  if (updateHash) {
    safeReplaceHash('#projects');
  }
}

function stepProjectModal(delta) {
  if (!state.activeProjectId) return;
  const navList = getDialogNavigationList();
  if (navList.length <= 1) return;
  const currentIdx = navList.findIndex((p) => p.id === state.activeProjectId);
  const nextIdx = (currentIdx + delta + navList.length) % navList.length;
  openProjectModal(navList[nextIdx].id);
}

function setLanguage(lang) {
  const normalized = lang === 'uk' ? 'uk' : 'en';
  state.lang = normalized;
  persistLang(normalized);
  renderStaticCopy();
  renderCategoryTabs();
  refreshProjects();
  if (els.dialog.open && state.activeProjectId) {
    renderProjectDialog();
  }
}

function handleGlobalKeyDown(e) {
  // Dialog-specific navigation
  if (els.dialog.open) {
    if (e.key === 'ArrowLeft' || e.key === 'h' || e.key === 'H') {
      e.preventDefault();
      stepProjectModal(-1);
    } else if (e.key === 'ArrowRight' || e.key === 'l' || e.key === 'L') {
      e.preventDefault();
      stepProjectModal(1);
    }
    return;
  }

  const activeEl = document.activeElement;
  const isTyping = activeEl === els.searchInput ||
    (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA'));

  if (isTyping) {
    if (e.key === 'Escape') {
      e.preventDefault();
      els.searchInput.blur();
    } else if (e.key === 'Enter' && state.filtered.length > 0) {
      e.preventDefault();
      openProjectModal(state.filtered[state.selectedIndex].id);
    } else if (e.key === 'ArrowDown' && state.filtered.length > 0) {
      e.preventDefault();
      setSelectedIndex(state.selectedIndex + 1, true);
    } else if (e.key === 'ArrowUp' && state.filtered.length > 0) {
      e.preventDefault();
      setSelectedIndex(state.selectedIndex - 1, true);
    }
    return;
  }

  if (e.metaKey || e.ctrlKey || e.altKey) return;

  if (e.key === '/') {
    e.preventDefault();
    els.searchInput.focus();
    els.searchInput.select();
  } else if (e.key === 'j' || e.key === 'J' || e.key === 'ArrowDown') {
    if (state.filtered.length > 0) {
      e.preventDefault();
      setSelectedIndex(state.selectedIndex + 1, true);
    }
  } else if (e.key === 'k' || e.key === 'K' || e.key === 'ArrowUp') {
    if (state.filtered.length > 0) {
      e.preventDefault();
      setSelectedIndex(state.selectedIndex - 1, true);
    }
  } else if (e.key === 'Enter') {
    // Respect focused native links/buttons other than project rows
    if (activeEl && (activeEl.tagName === 'A' || activeEl.tagName === 'BUTTON')) {
      return;
    }
    if (state.filtered.length > 0) {
      e.preventDefault();
      openProjectModal(state.filtered[state.selectedIndex].id);
    }
  }
}

function handleHashNavigation() {
  const slug = parseProjectHash(window.location.hash);
  if (slug) {
    const project = getProjectById(slug);
    if (project) {
      openProjectModal(project.id, { updateHash: false });
    }
  } else if (els.dialog.open) {
    closeProjectModal({ updateHash: false });
  }
}

function bindEvents() {
  for (const btn of els.langButtons) {
    btn.addEventListener('click', () => {
      setLanguage(btn.dataset.lang);
    });
  }

  els.searchInput.addEventListener('input', (e) => {
    state.query = e.target.value;
    state.selectedIndex = 0;
    refreshProjects();
  });

  els.searchClear.addEventListener('click', () => {
    state.query = '';
    els.searchInput.value = '';
    state.selectedIndex = 0;
    refreshProjects();
    els.searchInput.focus();
  });

  els.emptyReset.addEventListener('click', () => {
    state.category = 'all';
    state.query = '';
    els.searchInput.value = '';
    state.selectedIndex = 0;
    renderCategoryTabs();
    refreshProjects();
  });

  els.dialogClose.addEventListener('click', () => closeProjectModal());
  els.dialogPrev.addEventListener('click', () => stepProjectModal(-1));
  els.dialogNext.addEventListener('click', () => stepProjectModal(1));

  els.tabPreview.addEventListener('click', () => {
    state.diagramView = 'preview';
    renderProjectDialog();
  });

  els.tabArch.addEventListener('click', () => {
    state.diagramView = 'arch';
    renderProjectDialog();
  });

  // Light dismiss on backdrop click (native <dialog> fires click on dialog itself)
  els.dialog.addEventListener('click', (e) => {
    if (e.target === els.dialog) {
      closeProjectModal();
    }
  });

  // Sync URL hash when closed via native Escape key
  els.dialog.addEventListener('close', () => {
    if (state.activeProjectId !== null) {
      state.activeProjectId = null;
      safeReplaceHash('#projects');
    }
  });

  window.addEventListener('keydown', handleGlobalKeyDown);
  window.addEventListener('hashchange', handleHashNavigation);
}

function init() {
  applyAccentTokens(SITE_CONFIG.tint);
  renderStaticCopy();
  renderCategoryTabs();
  refreshProjects();
  bindEvents();

  if (els.canvas) {
    const force2D = new URLSearchParams(window.location.search).get('fallback2d') === '1';
    createAsciiWaveRenderer(els.canvas, {
      onStats: updateStatsHud,
      force2D,
    });
  }

  handleHashNavigation();
}

init();
