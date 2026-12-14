/**
 * Static portfolio catalog for filispeen.github.io.
 * Pure local data (zero GitHub API requests / zero rate limits).
 */

export const PROJECT_CATEGORIES = Object.freeze(['all', 'gfx', 'lua', 'web']);

export const PROJECTS = Object.freeze([
  {
    id: 'edpe',
    name: 'EDPE',
    category: 'gfx',
    status: 'ACTIVE',
    year: '2026',
    stack: ['C++20', 'DirectX', 'GLSL', 'ImGui', 'CMake'],
    shortDesc: {
      en: 'Deferred PBR rendering engine and real-time post-processing sandbox built on DirectX.',
      uk: 'Рушій відкладеного PBR-рендерингу та пісочниця пост-обробки реального часу на DirectX.',
    },
    fullDesc: {
      en: 'EDPE (Experimental Deferred Pipeline Engine) is a modular C++20 and DirectX renderer designed for rapid shader iteration, clustered lighting experiments, and GPU frame-time profiling. It combines a render-graph scheduler with live GLSL hot-reloading so passes can be tweaked without restarting the scene.',
      uk: 'EDPE (Experimental Deferred Pipeline Engine) - модульний рендерер на C++20 та DirectX для швидкої ітерації шейдерів, експериментів із кластерним освітленням і профілювання часу кадру GPU. Поєднує планувальник render-graph із гарячим перезавантаженням GLSL без перезапуску сцени.',
    },
    highlights: {
      en: [
        'Explicit render-graph barrier generation with automated G-buffer resource aliasing.',
        'Live SPIR-V shader recompilation and parameter reflection exposed to an inspection overlay.',
        'Physically-based metallic-roughness pipeline with ACES Filmic tonemapping and SSAO.',
      ],
      uk: [
        'Автоматична генерація барʼєрів render-graph та аліасинг ресурсів G-буфера.',
        'Гаряча перекомпіляція шейдерів SPIR-V із рефлексією параметрів у налагоджувальному інтерфейсі.',
        'Фізично коректний metallic-roughness пайплайн із ACES Filmic tonemapping та SSAO.',
      ],
    },
    links: [
      { label: { en: 'Repository', uk: 'Репозиторій' }, url: 'https://github.com/filispeen/EDPE' },
      { label: { en: 'Render Graph Notes', uk: 'Нотатки Render Graph' }, url: 'https://github.com/filispeen/EDPE#architecture' },
    ],
    asciiBanner: [
      '  ███████╗██████╗ ██████╗ ███████╗',
      '  ██╔════╝██╔══██╗██╔══██╗██╔════╝',
      '  █████╗  ██║  ██║██████╔╝█████╗  ',
      '  ██╔══╝  ██║  ██║██╔═══╝ ██╔══╝  ',
      '  ███████╗██████╔╝██║     ███████╗',
      '  ╚══════╝╚═════╝ ╚═╝     ╚══════╝',
      '  // DirectX Deferred PBR Engine   ',
    ].join('\n'),
    asciiArch: [
      '+---------------+     +------------------+     +--------------+',
      '| Scene / glTF  | --> |  Render Graph    | --> | G-Buffer     |',
      '| ECS Registry  |     |  Barrier Solver  |     | Albedo/Norm  |',
      '+---------------+     +------------------+     +------+-------+',
      '                                                      |',
      '  +--------------+     +-----------------+            v',
      '  | Swapchain    | <-- | Post-FX + ACES  | <-- +--------------+',
      '  | Present      |     | SSAO + Bloom    |     | Clustered    |',
      '  +--------------+     +-----------------+     | PBR Lighting |',
      '                                               +--------------+',
    ].join('\n'),
  },
  {
    id: 'imgui-live-studio',
    name: 'ImGui Live Studio',
    category: 'gfx',
    status: 'RELEASED',
    year: '2026',
    stack: ['C++20', 'Dear ImGui', 'OpenGL', 'GLFW', 'JSON'],
    shortDesc: {
      en: 'Interactive visual layout builder and theme workbench for Dear ImGui with C++ codegen.',
      uk: 'Інтерактивний конструктор інтерфейсів і редактор тем для Dear ImGui з генерацією C++ коду.',
    },
    fullDesc: {
      en: 'ImGui Live Studio eliminates trial-and-error recompiles when crafting dense desktop tools and debug HUDs. Compose docked panels, tune style variables with real-time WCAG contrast checks, and export clean, idiomatic C++ snippets or portable JSON presets.',
      uk: 'ImGui Live Studio позбавляє нескінченних перекомпіляцій під час створення десктопних утиліт і debug-інтерфейсів. Проєктуйте панелі, налаштовуйте змінні стилю з миттєвою перевіркою контрасту та експортуйте чистий C++ код або JSON-пресети.',
    },
    highlights: {
      en: [
        'Bidirectional tree inspector for windows, tables, child regions, and docking splits.',
        'Deterministic C++20 code generator producing human-readable, zero-dependency draw functions.',
        'Real-time theme palette editor with instant dark/light preset serialization.',
      ],
      uk: [
        'Двосторонній інспектор дерева віджетів для вікон, таблиць, контейнерів і docking-розкладок.',
        'Детермінований генератор C++20 коду, що створює читабельні функції малювання без залежностей.',
        'Редактор палітр у реальному часі з миттєвою серіалізацією темних і світлих пресетів.',
      ],
    },
    links: [
      { label: { en: 'Repository', uk: 'Репозиторій' }, url: 'https://github.com/filispeen/ImGui-Live-Studio' },
      { label: { en: 'Releases', uk: 'Релізи' }, url: 'https://github.com/filispeen/ImGui-Live-Studio/releases' },
    ],
    asciiBanner: [
      '  +------------------------------------------+',
      '  | [ImGui Live Studio]            [_][□][x] |',
      '  +--------------+---------------------------+',
      '  | HIERARCHY    | CANVAS PREVIEW            |',
      '  | > MainDock   |  [SliderFloat] ====o----  |',
      '  |   - Toolbar  |  [ColorEdit3 ] [■] #D99B  |',
      '  |   - Viewport |  [Export C++ ] -> ready   |',
      '  +--------------+---------------------------+',
    ].join('\n'),
    asciiArch: [
      '+----------------+     +-------------------+     +-------------+',
      '| Widget Palette | --> | Scene Tree AST    | --> | Live ImGui  |',
      '| & Style Tokens |     | Undo / Redo Stack |     | Viewport    |',
      '+----------------+     +---------+---------+     +-------------+',
      '                                 |',
      '                                 v',
      '                       +-------------------+     +-------------+',
      '                       | Emitter Pipeline  | --> | .cpp / .h   |',
      '                       | Formatter & Diff  |     | .json theme |',
      '                       +-------------------+     +-------------+',
    ].join('\n'),
  },
  {
    id: 'discord-lua',
    name: 'discord.lua',
    category: 'lua',
    status: 'RELEASED',
    year: '2026',
    stack: ['Lua 5.4', 'LuaJIT', 'libuv', 'WebSockets', 'REST'],
    shortDesc: {
      en: 'Coroutine-driven Discord Gateway and REST API library with minimal footprint.',
      uk: 'Асинхронна бібліотека Discord Gateway та REST API на корутинах із мінімальним оверхедом.',
    },
    fullDesc: {
      en: 'discord.lua wraps the Discord Gateway v10 WebSocket protocol and rate-limited REST endpoints in clean Lua coroutines. Built for embedded bots, game-server bridges, and lightweight automation where Node.js or Python memory overhead is undesirable.',
      uk: 'discord.lua огортає WebSocket-протокол Discord Gateway v10 та REST-ендпоінти з rate-limiter у лаконічні корутини Lua. Створена для вбудованих ботів, мостів ігрових серверів і легкої автоматизації без зайвого споживання памʼяті.',
    },
    highlights: {
      en: [
        'Automatic Gateway sharding, heartbeat jitter handling, and transparent session resume.',
        'Per-route bucket rate limiter that queues burst requests without dropping payloads.',
        'Clean coroutine async API compatible with both Lua 5.4 and LuaJIT runtimes.',
      ],
      uk: [
        'Автоматичний шардинг Gateway, обробка heartbeat та прозоре відновлення сесій.',
        'Пер-маршрутний bucket rate-limiter, що ставить пікові запити в чергу без втрат.',
        'Зручний асинхронний API на корутинах із підтримкою Lua 5.4 та LuaJIT.',
      ],
    },
    links: [
      { label: { en: 'Repository', uk: 'Репозиторій' }, url: 'https://github.com/filispeen/discord.lua' },
    ],
    asciiBanner: [
      '      _ _                       _   _             ',
      '   __| (_)___  ___ ___  _ __ __| | | |_   _  __ _ ',
      '  / _` | / __|/ __/ _ \\| \'__/ _` | | | | | |/ _` |',
      ' | (_| | \\__ \\ (_| (_) | | | (_| |_| | |_| | (_| |',
      '  \\__,_|_|___/\\___\\___/|_|  \\__,_(_)_|\\__,_|\\__,_|',
      '  // Coroutine Gateway v10 + REST Client          ',
    ].join('\n'),
    asciiArch: [
      '+----------------+     +-------------------+     +------------+',
      '| Gateway WS v10 | --> | Event Dispatcher  | --> | User Lua   |',
      '| Heartbeat/Shard|     | Coroutine Pool    |     | Handlers   |',
      '+----------------+     +---------+---------+     +-----+------+',
      '                                 ^                     |',
      '                                 |                     v',
      '                       +---------+---------+     +------------+',
      '                       | libuv Event Loop  | <-- | REST Queue |',
      '                       | TLS / Socket I/O  |     | Rate Bucket|',
      '                       +-------------------+     +------------+',
    ].join('\n'),
  },
  {
    id: 'bitrate-calc',
    name: 'Bitrate-Calc',
    category: 'web',
    status: 'RELEASED',
    year: '2026',
    stack: ['TypeScript', 'HTML5 Canvas', 'Codec Curves', 'CSS'],
    shortDesc: {
      en: 'Precision video and live-stream bitrate calculator for AV1, HEVC, and H.264 workflows.',
      uk: 'Точний калькулятор бітрейту відео та стрімів для кодеків AV1, HEVC і H.264.',
    },
    fullDesc: {
      en: 'Bitrate-Calc computes target bitrates, bits-per-pixel (BPP) density, and file size budgets across resolutions, frame rates, and motion complexity tiers. Includes presets for Twitch, YouTube HDR, and archival FFmpeg CRF/2-pass encodes.',
      uk: 'Bitrate-Calc розраховує цільовий бітрейт, щільність біт на піксель (BPP) та очікуваний розмір файлу для різних роздільностей, частот кадрів і складності руху. Містить пресети для Twitch, YouTube HDR та архівного кодування FFmpeg.',
    },
    highlights: {
      en: [
        'Side-by-side efficiency curves comparing H.264, HEVC, and AV1 across motion profiles.',
        'One-click FFmpeg and OBS Studio encoder flag generation for CBR, VBR, and 2-pass modes.',
        'Runs 100% client-side with zero external dependencies and instant URL state sharing.',
      ],
      uk: [
        'Порівняльні криві ефективності H.264, HEVC та AV1 для різних профілів динаміки кадру.',
        'Миттєва генерація прапорів кодувальника FFmpeg та OBS Studio для CBR, VBR і 2-pass.',
        'Працює на 100% у браузері без зовнішніх залежностей і з миттєвим збереженням стану в URL.',
      ],
    },
    links: [
      { label: { en: 'Repository', uk: 'Репозиторій' }, url: 'https://github.com/filispeen/Bitrate-Calc' },
    ],
    asciiBanner: [
      '  +------------------------------------------+',
      '  | BITRATE-CALC // 1440p @ 60fps // AV1     |',
      '  +------------------------------------------+',
      '  | BPP    : 0.084  [||||||||||||----] OPT   |',
      '  | TARGET : 11,400 kbps  (~4.98 GB / hr)    |',
      '  | AUDIO  : 192 kbps Opus                   |',
      '  +------------------------------------------+',
    ].join('\n'),
    asciiArch: [
      '+----------------+     +-------------------+     +-------------+',
      '| Res / FPS /    | --> | BPP & Motion      | --> | Target kbps |',
      '| Codec Inputs   |     | Efficiency Model  |     | File Budget |',
      '+----------------+     +---------+---------+     +-------------+',
      '                                 |',
      '                                 v',
      '                       +-------------------+     +-------------+',
      '                       | Preset Resolver   | --> | FFmpeg CLI  |',
      '                       | Twitch / YT / VOD |     | OBS Profile |',
      '                       +-------------------+     +-------------+',
    ].join('\n'),
  },
]);

/**
 * Filters projects by category and free-text query across name, active-language
 * descriptions, and tech stack tokens.
 *
 * @param {{ category?: string, query?: string, lang?: 'en' | 'uk' }} params
 */
export function filterProjects({ category = 'all', query = '', lang = 'en' } = {}) {
  const activeLang = lang === 'uk' ? 'uk' : 'en';
  const normalizedCat = (category || 'all').toLowerCase();
  const q = (query || '').trim().toLowerCase();

  return PROJECTS.filter((project) => {
    if (normalizedCat !== 'all' && project.category !== normalizedCat) {
      return false;
    }
    if (!q) return true;

    const haystack = [
      project.id,
      project.name,
      project.category,
      project.status,
      project.shortDesc[activeLang],
      project.fullDesc[activeLang],
      ...project.stack,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });
}

/**
 * Looks up a project by its slug id.
 * @param {string} id
 */
export function getProjectById(id) {
  if (!id) return null;
  const target = String(id).trim().toLowerCase();
  return PROJECTS.find((p) => p.id.toLowerCase() === target) || null;
}
