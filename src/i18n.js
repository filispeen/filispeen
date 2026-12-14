/**
 * Bilingual (EN / UK) localization dictionary and language detection.
 */

import { SITE_CONFIG } from './config.js';

export const LANG_STORAGE_KEY = 'filispeen_lang';
export const SUPPORTED_LANGS = Object.freeze(['en', 'uk']);

export const DICTIONARY = Object.freeze({
  en: Object.freeze({
    meta: {
      title: 'filispeen.github.io - Systems, Graphics & Tools',
      description: 'Personal developer portfolio of filispeen - C++/DirectX graphics, Rust systems tooling, Lua libraries, and web utilities.',
    },
    nav: {
      brandAria: 'filispeen home - scroll to top',
      langSwitchAria: 'Language switcher',
      statsAria: 'Renderer telemetry',
    },
    hero: {
      cardLabel: 'IDENTITY',
      prompt: 'whoami',
      handle: 'filispeen',
      role: 'Graphics & Systems Engineer',
      bio: 'Building real-time rendering engines, low-overhead Rust CLI tools, Lua runtime libraries, and precision web utilities. Focused on deterministic performance, clean interfaces, and zero bloat.',
      primaryCta: 'PROJECTS',
      secondaryCta: 'GITHUB',
      hints: {
        nav: 'navigate',
        open: 'inspect',
        search: 'search',
        waves: 'Click / Drag waves',
      },
    },
    projects: {
      sectionLabel: 'CATALOG',
      title: 'Selected Projects',
      subtitle: 'Filter by stack, search live, or step through entries with keyboard shortcuts.',
      showing: (shown, total) => `${shown} / ${total}`,
      categories: {
        all: 'ALL',
        gfx: 'C++ / GFX',
        rust: 'RUST',
        lua: 'LUA',
        web: 'WEB / TOOLS',
      },
      searchPlaceholder: 'Filter by name, description, or stack...',
      searchAria: 'Search projects',
      searchClear: 'Clear search',
      colIndex: '#',
      colProject: 'PROJECT',
      colStack: 'STACK',
      colStatus: 'STATUS',
      status: {
        ACTIVE: 'ACTIVE',
        RELEASED: 'RELEASED',
      },
      emptyTitle: 'No matching projects found.',
      emptyBody: 'Try another keyword or clear active category filters.',
      emptyReset: 'Reset filters',
      rowActionHint: 'Inspect',
    },
    modal: {
      close: '[ESC] CLOSE',
      closeAria: 'Close project details',
      tabPreview: 'ASCII PREVIEW',
      tabArch: 'ARCHITECTURE',
      highlightsTitle: 'KEY HIGHLIGHTS',
      stackTitle: 'TECH STACK',
      linksTitle: 'LINKS',
      prev: 'PREV',
      next: 'NEXT',
      prevAria: 'Previous project',
      nextAria: 'Next project',
      position: (index, total) => `${String(index).padStart(2, '0')} / ${String(total).padStart(2, '0')}`,
      statusLabel: 'STATUS',
      yearLabel: 'YEAR',
      categoryLabel: 'DOMAIN',
    },
    footer: {
      built: 'Static ES modules · Zero frameworks · WebGL ASCII wave simulation',
      github: 'github.com/filispeen',
    },
  }),
  uk: Object.freeze({
    meta: {
      title: 'filispeen.github.io - Графіка, Системи та Інструменти',
      description: 'Особисте портфоліо filispeen - C++/DirectX графіка, системні утиліти на Rust, бібліотеки Lua та веб-інструменти.',
    },
    nav: {
      brandAria: 'filispeen на початок сторінки',
      langSwitchAria: 'Перемикач мови',
      statsAria: 'Телеметрія рендерера',
    },
    hero: {
      cardLabel: 'ІДЕНТИЧНІСТЬ',
      prompt: 'whoami',
      handle: 'filispeen',
      role: 'Інженер графіки та системного ПЗ',
      bio: 'Створюю рушії рендерингу реального часу, швидкі CLI-утиліти на Rust, легкі бібліотеки для Lua та точні веб-інструменти. Фокус на передбачуваній швидкодії, чистих інтерфейсах і відсутності зайвого.',
      primaryCta: 'ПРОЄКТИ',
      secondaryCta: 'GITHUB',
      hints: {
        nav: 'навігація',
        open: 'деталі',
        search: 'пошук',
        waves: 'Клік / Рух - хвилі',
      },
    },
    projects: {
      sectionLabel: 'КАТАЛОГ',
      title: 'Вибрані проєкти',
      subtitle: 'Фільтруйте за стеком, шукайте в реальному часі або гортайте список із клавіатури.',
      showing: (shown, total) => `${shown} / ${total}`,
      categories: {
        all: 'УСІ',
        gfx: 'C++ / GFX',
        rust: 'RUST',
        lua: 'LUA',
        web: 'WEB / TOOLS',
      },
      searchPlaceholder: 'Пошук за назвою, описом або стеком...',
      searchAria: 'Пошук проєктів',
      searchClear: 'Очистити пошук',
      colIndex: '#',
      colProject: 'ПРОЄКТ',
      colStack: 'СТЕК',
      colStatus: 'СТАТУС',
      status: {
        ACTIVE: 'АКТИВНИЙ',
        RELEASED: 'РЕЛІЗ',
      },
      emptyTitle: 'Проєктів за запитом не знайдено.',
      emptyBody: 'Спробуйте інший запит або скиньте активні фільтри категорій.',
      emptyReset: 'Скинути фільтри',
      rowActionHint: 'Деталі',
    },
    modal: {
      close: '[ESC] ЗАКРИТИ',
      closeAria: 'Закрити деталі проєкту',
      tabPreview: 'ASCII ПРЕВʼЮ',
      tabArch: 'АРХІТЕКТУРА',
      highlightsTitle: 'КЛЮЧОВІ ОСОБЛИВОСТІ',
      stackTitle: 'СТЕК ТЕХНОЛОГІЙ',
      linksTitle: 'ПОСИЛАННЯ',
      prev: 'ПОПЕРЕДНІЙ',
      next: 'НАСТУПНИЙ',
      prevAria: 'Попередній проєкт',
      nextAria: 'Наступний проєкт',
      position: (index, total) => `${String(index).padStart(2, '0')} / ${String(total).padStart(2, '0')}`,
      statusLabel: 'СТАТУС',
      yearLabel: 'РІК',
      categoryLabel: 'НАПРЯМ',
    },
    footer: {
      built: 'Статичні ES-модулі · Без фреймворків · WebGL ASCII-симуляція хвиль',
      github: 'github.com/filispeen',
    },
  }),
});

/**
 * Safely reads a saved language choice from storage.
 * @param {Storage | null} storage
 * @returns {'en' | 'uk' | null}
 */
export function readStoredLang(storage = typeof window !== 'undefined' ? window.localStorage : null) {
  try {
    const saved = storage?.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'uk') {
      return saved;
    }
  } catch {
    // Ignore storage access restrictions (private mode / sandboxed iframe)
  }
  return null;
}

/**
 * Safely persists the selected language to storage.
 * @param {'en' | 'uk'} lang
 * @param {Storage | null} [storage]
 */
export function persistLang(lang, storage = typeof window !== 'undefined' ? window.localStorage : null) {
  if (lang !== 'en' && lang !== 'uk') return;
  try {
    storage?.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage write errors
  }
}

/**
 * Detects initial language:
 * 1. Explicit saved user preference in localStorage (`filispeen_lang`).
 * 2. Browser/system languages (`navigator.languages` / `navigator.language`):
 *    first supported match starting with `uk` selects Ukrainian; otherwise default (`en`).
 *
 * @param {{ storage?: Storage | null, navigatorObj?: { languages?: readonly string[], language?: string } | null, defaultLang?: 'en' | 'uk' }} [options]
 * @returns {'en' | 'uk'}
 */
export function detectInitialLang(options = {}) {
  const storage = 'storage' in options
    ? options.storage
    : (typeof window !== 'undefined' ? window.localStorage : null);
  const navigatorObj = 'navigatorObj' in options
    ? options.navigatorObj
    : (typeof navigator !== 'undefined' ? navigator : null);
  const defaultLang = options.defaultLang || (SITE_CONFIG.defaultLang === 'uk' ? 'uk' : 'en');

  const stored = readStoredLang(storage);
  if (stored) {
    return stored;
  }

  const candidates = [];
  if (navigatorObj) {
    if (Array.isArray(navigatorObj.languages) && navigatorObj.languages.length > 0) {
      candidates.push(...navigatorObj.languages);
    } else if (typeof navigatorObj.language === 'string' && navigatorObj.language) {
      candidates.push(navigatorObj.language);
    }
  }

  for (const locale of candidates) {
    if (typeof locale !== 'string') continue;
    const normalized = locale.trim().toLowerCase();
    if (normalized === 'uk' || normalized.startsWith('uk-') || normalized.startsWith('uk_')) {
      return 'uk';
    }
    if (normalized === 'en' || normalized.startsWith('en-') || normalized.startsWith('en_')) {
      return 'en';
    }
  }

  return defaultLang;
}

/**
 * Returns the dictionary for the given language code, defaulting to English.
 * @param {string} lang
 */
export function getDict(lang) {
  return lang === 'uk' ? DICTIONARY.uk : DICTIONARY.en;
}
