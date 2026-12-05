// Реестр модов Газилы 03 (работает и на file://, и на HTTP-сервере)
window.GAZILA03_MOD_REGISTRY = [
  {
    id: 'bugfixes',
    name: 'Багфиксы оригинала (9 исправлений)',
    version: '1.0',
    author: 'Gazila 03 Web Patch',
    description: 'Исправляет 9 багов оригинального JAR: рекорды соперников, перенос кириллицы, звук в паузе, следы крови, координаты колеса, физику коллизий, спрайты пешеходов, лимит скорости и стрелки справки.',
    basePath: 'mods/bugfixes/',
    source: 'mods/bugfixes',
    enabled: true,
    script: 'mod.js'
  },
  {
    id: 'optimization',
    name: 'Оптимизация рендера и 60–120 FPS',
    version: '1.0',
    author: 'Gazila 03 Web Patch',
    description: 'Запекает карту района и деревья, кэширует шрифты и повороты авто, ускоряет физику h.class без BigInt/GC, убирает клипы мигалок/светофоров и стабилизирует камеру под 30/60/120 FPS.',
    basePath: 'mods/optimization/',
    source: 'mods/optimization',
    enabled: true,
    script: 'mod.js'
  },
  {
    id: 'widescreen-16-9',
    name: 'Широкий экран 16:9 (640×360)',
    version: '1.0',
    author: 'Gazila 03 Web Patch',
    description: 'Расширяет игровой обзор Газилы 03 до точного нативного 16:9 (640×360) без растягивания картинки, адаптирует камеру, стрелку вызовов, баннеры, HUD и центрирует меню.',
    basePath: 'mods/widescreen-16-9/',
    source: 'mods/widescreen-16-9',
    enabled: true,
    script: 'mod.js'
  },
  {
    id: 'zvx-ui',
    name: 'ZVX UI 03 (ПК-меню, районы, гараж на 8 категорий и помощь)',
    version: '1.1',
    author: 'ZVX',
    description: 'Полный ПК-интерфейс с нуля для «Газилы 03»: рекомендация Автошколы, отдельная вкладка «Помощь» с 7 иконками бонусов, 8 районов, гараж на 8 категорий тюнинга, рейтинг с аватарами, пауза и итоги.',
    basePath: 'mods/zvx-ui/',
    source: 'mods/zvx-ui',
    enabled: true,
    script: 'mod.js'
  },
  {
    id: 'pc-controls',
    name: 'Нормальное ПК-управление (фикс заднего хода)',
    version: '1.0',
    author: 'Gazila 03 Web Patch',
    description: 'Исправляет инверсию руля на заднем ходу (влево = поворот влево), включает одновременное руление с газом/тормозом, плавный накат при отпускании газа, управляемый задний ход и отзывчивый руль.',
    basePath: 'mods/pc-controls/',
    source: 'mods/pc-controls',
    enabled: true,
    script: 'mod.js'
  },
  {
    id: 'offroad-4x4',
    name: 'Внедорожная Газель (без замедления)',
    version: '1.0',
    author: 'Gazila 03 Web SDK',
    description: 'Отключает штраф к скорости на тротуарах, газонах и обочинах: нитро и бонус ускорения работают на любой поверхности без потери тяги.',
    basePath: 'mods/offroad-4x4/',
    source: 'mods/offroad-4x4',
    enabled: false,
    script: 'mod.js'
  },
  {
    id: 'turbo-gazel',
    name: 'Турбо-Газель',
    version: '1.0',
    author: 'Gazila 03 Web SDK',
    description: 'Увеличивает разгон, максимальную скорость и запас времени на 50%, добавляет индикатор TURBO.',
    basePath: 'mods/turbo-gazel/',
    source: 'mods/turbo-gazel',
    enabled: false,
    script: 'mod.js'
  },
  {
    id: 'rich-start',
    name: 'Стартовый капитал +50 000',
    version: '1.0',
    author: 'Gazila 03 Web SDK',
    description: 'Выдаёт 50 000 в начале сессии для теста тюнинга и открытия районов, меняет строку загрузки.',
    basePath: 'mods/rich-start/',
    source: 'mods/rich-start',
    enabled: false,
    strings: { '51': 'ЗАГРУЗКА (MOD)...' },
    script: 'mod.js'
  }
];
