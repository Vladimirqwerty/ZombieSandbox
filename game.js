/* ============================================================
   ЗОМБИ-ПЕСОЧНИЦА — мобильная survival-песочница (вид сверху)
   Ванильный JS, без внешних зависимостей. Работает офлайн (PWA).
   ============================================================ */
(function () {
  'use strict';

  /* ==================== КОНСТАНТЫ ==================== */
  const TILE = 36;
  const WORLD_W = 72, WORLD_H = 72;   // карта расширена с 64×64
  const WORLD_PX = WORLD_W * TILE;
  const CX = WORLD_W / 2, CY = WORLD_H / 2;
  let DAY_LEN = 165, NIGHT_LEN = 85, CYCLE = DAY_LEN + NIGHT_LEN;
  const MAX_Z = 90;
  const SAVE_KEY = 'zs_v1';
  const PLAYER_SPEED = 168, BUILD_RANGE = 195;
  const MELEE_DMG = 46, MELEE_RANGE = 68, MELEE_CD = 0.42;
  const HIT_STOP_T = 0.07, HIT_STOP_SCALE = 0.15;   // V: стоп-кадр на тяжёлых киллах
  const SHOT_DMG = 34, SHOT_CD = 0.30, BULLET_SPEED = 600;
  const TURRET_DMG = 19, TURRET_CD = 0.55, TURRET_RANGE = 280;
  const Z_RADIUS = 12;

  /* ==================== РЕСУРСЫ ==================== */
  const RES = {
    wood:  { n: 'Дерево', i: '🪵', c: '#c08a4e' },
    scrap: { n: 'Металл', i: '⚙', c: '#b9c2c9' },
    elec:  { n: 'Электроника', i: '🔋', c: '#7ee0d0' },
    food:  { n: 'Еда', i: '🥫', c: '#c8e06a' },
    ammo:  { n: 'Патроны', i: '📦', c: '#e0b062' },
    /* R3: сплав и изотоп — не добываются из ресурсов, их продают торговцы (единственный sink) */
    alloy: { n: 'Сплав', i: '🔩', c: '#9fb3c8' },
    isotope: { n: 'Изотоп', i: '☢', c: '#a7e05a' },
    /* R3: валюта. Лежит не в инвентаре, а в state.gold — но чип рисуется из этого каталога */
    gold:  { n: 'Монеты', i: '🪙', c: '#f0c05a' }
  };

  /* ==================== ПОСТРОЙКИ И ПРЕДМЕТЫ ==================== */
  const ITEMS = {
    wall_wood:  { n: 'Деревянная стена', cat: 'walls', cost: { wood: 10 }, hp: 150, solid: 1,
                  d: 'Дёшево, ставится быстро. Основной материал стен.' },
    wall_metal: { n: 'Металл. стена', cat: 'walls', cost: { wood: 6, scrap: 10 }, hp: 430, solid: 1, req: 'bench',
                  d: 'Держит долгие натиски. Прочность в 3 раза выше.' },
    /* R3: топ-оборона. Сплав покупается у торговцев за монеты — обычным сбором не достать */
    wall_concrete: { n: 'Бетонная стена', cat: 'walls', cost: { scrap: 25, alloy: 1 }, hp: 900, solid: 1, req: 'forge',
                  d: 'Прочность 900. Нужен 🔩 Сплав — его продаёт мародёр в руинах города.' },
    door:       { n: 'Дверь', cat: 'walls', cost: { wood: 8, scrap: 5 }, hp: 190, solid: 1, req: 'bench',
                  d: 'Проём в стене. Закрой его — и ночь станет легче.' },
    car_wreck:  { n: 'Остов машины', cat: 'walls', cost: {}, hp: 1200, solid: 1, hidden: 1,
                  d: 'Твой дом теперь. Хаб стадий: Остов → Каркас → На колёсах → Броневик.' },
    trap:       { n: 'Ловушка', cat: 'def', cost: { scrap: 6 }, hp: 80, req: 'forge',
                  d: 'Жжёт зомби, которые на неё наступают. Энергия не нужна.' },
    turret:     { n: 'Турель', cat: 'def', cost: { scrap: 16, elec: 10 }, hp: 170, solid: 1, power: -6, req: 'power_st',
                  d: 'Стреляет сама. Нужно 6 ⚡ — держи её в сети с панелью.' },
    lamp:       { n: 'Лампа', cat: 'def', cost: { elec: 5 }, hp: 70, power: -2, req: 'power_st',
                  d: 'Свет в радиусе и защита от ночных тварей. Нужно 2 ⚡.' },
    solar:      { n: 'Солнечная панель', cat: 'power', cost: { elec: 10, scrap: 8 }, hp: 100, power: 10, req: 'power_st',
                  d: '+10 ⚡ только днём. Ставь на открытом месте.' },
    generator:  { n: 'Генератор', cat: 'power', cost: { scrap: 16, wood: 8 }, hp: 220, power: 14, fuel: 'wood', req: 'power_st',
                  d: '+14 ⚡ в любое время. Ест дерево из инвентаря сам.' },
    /* R3: замыкает энергосистему. Изотоп покупается у механика промзоны */
    nuclear_gen: { n: 'Ядерный генератор', cat: 'power', cost: { scrap: 40, elec: 10, isotope: 2 }, hp: 260, power: 30, req: 'power_st',
                  d: '+30 ⚡ всегда, без топлива. Нужен ☢ Изотоп — его продаёт механик промзоны.' },
    /* V: прожектор — сканирующий конус света, зомби в нём теряют скорость */
    spot_light: { n: 'Прожектор', cat: 'power', cost: { scrap: 30, alloy: 2, elec: 6 }, hp: 160, power: -8, req: 'power_st', solid: 1,
                  d: 'Ночью конус света: зомби в нём медленнее на 45%. Нужна электросеть.' },
    battery:    { n: 'Аккумулятор', cat: 'power', cost: { scrap: 12, elec: 6 }, hp: 140, cap: 150, req: 'power_st',
                  d: 'Копит энергию днём и отдаёт ночью.' },
    farm:       { n: 'Ферма', cat: 'food', cost: { wood: 10, scrap: 4 }, hp: 110,
                  d: 'Даёт 1 еду каждые 5 секунд. Зомби её не едят.' },
    /* станки — открывают рецепты */
    bench:      { n: 'Верстак', cat: 'work', cost: { wood: 15, scrap: 5 }, hp: 130,
                  d: 'Открывает: металл. стены, двери, аптечки, патроны.' },
    recycler:   { n: 'Разборщик', cat: 'work', cost: { scrap: 18, wood: 6 }, hp: 160, req: 'bench',
                  d: 'Разбирает хлам: каждые 12 сек превращает 3 металла в 1 🔋.' },
    forge:      { n: 'Кузница', cat: 'work', cost: { scrap: 25, wood: 10 }, hp: 170,
                  d: 'Открывает: ловушки, турели, броню, скутер.' },
    power_st:   { n: 'Электрощитовая', cat: 'work', cost: { scrap: 20, elec: 6 }, hp: 150,
                  d: 'Открывает: панели, генераторы, аккумуляторы, лампы.' },
    radio_st:   { n: 'Рация', cat: 'work', cost: { scrap: 15, elec: 5 }, hp: 120, solid: 1,
                  d: 'Выход на выживших: радио становится подробнее, на карте виден дым костра.' },
    /* расходники */
    medkit:     { n: 'Аптечка', cat: 'gear', cost: { wood: 3, scrap: 2 }, use: 1, req: 'bench',
                  d: 'Сразу +45 ❤. Тратится по нажатию.' },
    ammo_box:   { n: 'Патроны ×8', cat: 'gear', cost: { scrap: 3 }, use: 1, req: 'bench',
                  d: 'Сразу +8 патронов в инвентарь.' },
    repair:     { n: 'Ремонт', cat: 'gear', cost: { wood: 1, scrap: 1 }, use: 1, req: 'bench',
                  d: 'Чинит ближайшую повреждённую постройку на +80 HP.' },
    cloth_armor:{ n: 'Тряпичная броня', cat: 'gear', cost: { wood: 8, scrap: 6 }, use: 1, req: 'forge', armor: 0.2,
                  d: '−20% входящего урона. Носится всегда.' },
    iron_armor: { n: 'Металл. доспех', cat: 'gear', cost: { scrap: 22, wood: 10 }, use: 1, req: 'forge', armor: 0.38,
                  d: '−38% входящего урона. Заменяет тряпичную броню.' },
    /* питомцы */
    dog:        { n: 'Собака', cat: 'pets', cost: { food: 30, scrap: 10 }, use: 1,
                  d: 'Кусает зомби рядом: 18 урона. Ест 1 еду раз в 40 сек.' },
    wolf:       { n: 'Волк', cat: 'pets', cost: { food: 60, scrap: 22 }, use: 1,
                  d: 'Кусает сильнее: 32 урона. Ест 1 еду раз в 30 сек.' },
    eagle:      { n: 'Орёл', cat: 'pets', cost: { food: 80, elec: 10 }, use: 1,
                  d: 'Снижает спавн зомби на 30% и подсвечивает их. Ест 1 еду раз в 45 сек.' },
    /* транспорт */
    bike:       { n: 'Скутер', cat: 'veh', cost: { scrap: 26, wood: 12, elec: 4 }, use: 1, req: 'forge',
                  d: 'Ездит: +80% скорости. Топливо — дерево, 1 за 12 сек.' }
  };
  const CATS = [
    { id: 'walls', n: 'Стены' },
    { id: 'def', n: 'Оборона' },
    { id: 'power', n: 'Энергия' },
    { id: 'food', n: 'Еда' },
    { id: 'work', n: 'Станки' },
    { id: 'gear', n: 'Снаряжение' },
    { id: 'pets', n: 'Питомцы' },
    { id: 'veh', n: 'Транспорт' }
  ];

  /* ==================== КЛАССЫ (Character) ==================== */
  const CLASSES = {
    survivor: { n: 'Выживший', i: '🧑', d: 'Универсал: без слабых и сильных сторон.',
                 bonus: 'Старт: +15 дерева, +15 металла, +10 патронов' },
    engineer: { n: 'Инженер', i: '🔧', d: 'Специалист по энергии и технике.',
                 bonus: 'Панели +50% ⚡, аккумуляторы +50% ёмкости' },
    builder:  { n: 'Строитель', i: '🧱', d: 'Дёшево и крепко строит.',
                 bonus: 'Стены: −25% ресурсов, +25% прочности' },
    hunter:   { n: 'Охотник', i: '🎯', d: 'Максимум урона в ближнем бою.',
                 bonus: 'Урон оружия и турелей +30%' },
    medic:    { n: 'Медик', i: '💊', d: 'Держится в бою дольше всех.',
                 bonus: 'Регенерация +60%, аптечка дешевле на 30%' }
  };

  /* ==================== ХАРАКТЕРИСТИКИ (этап1) ====================
     5 черт поверх классов. За уровень: +1 очко навыка (sp) и +1 очко черты (tp).
     Влияние — множители в точках применения (strMul/perLootMul/chaMul/intMul, этап1/2). */
  const TRAIT_KEYS = ['STR', 'PER', 'END', 'CHA', 'INT'];
  const TRAIT_MAX = 10, MAX_LEVEL = 30;
  const TRAIT_STEP = { STR: 0.04, PER: 0.08, CHA: 0.05, INT: 0.05 };   // этап1/2: доля за ступень сверх 1
  const CHA_CAP = 0.2;   // потолок скидки харизмы
  const TRAITS = {
    STR: { n: 'Сила', i: '💪', d: 'Урон в ближнем бою (+4%/ступень)' },
    PER:  { n: 'Восприятие', i: '👁', d: 'Шанс лута с трупов и куч (+8%/ступень)' },
    END:  { n: 'Выносливость', i: '🫀', d: '+10 макс. HP за ступень' },
    CHA:  { n: 'Харизма', i: '🗣', d: 'Цены у торговцев (−5%/ступень, макс −20%)' },
    INT:  { n: 'Интеллект', i: '🧠', d: 'Скорость разборщика (+5%/ступень), лаборатория' }
  };

  /* ==================== ПИТОМЦЫ (Pets) ==================== */
  const PETS = {
    dog:   { n: 'Собака', i: '🐕', dmg: 18, cd: 0.9, range: 135, feed: 40, col: '#c8a06a', r: 11, speed: 155 },
    wolf:  { n: 'Волк', i: '🐺', dmg: 32, cd: 1.0, range: 155, feed: 30, col: '#8d8d99', r: 12, speed: 170 },
    eagle: { n: 'Орёл', i: '🦅', dmg: 12, cd: 0.7, range: 240, feed: 45, col: '#b08a52', r: 10, speed: 245 }
  };

  /* ==================== ЗАДАНИЯ (Quests) ==================== */
  const QUESTS = [
    { id: 'gather', n: 'Сбор ресурсов', need: 25, type: 'gather', reward: { scrap: 15, wood: 10, gold: 8 }, xp: 20,
      d: 'Собери 25 единиц ресурсов' },
    { id: 'kills',  n: 'Зачистка зомби', need: 20, type: 'kills', reward: { ammo: 12, food: 5, gold: 12 }, xp: 25,
      d: 'Убей 20 зомби' },
    { id: 'build',  n: 'Укрепление базы', need: 12, type: 'build', reward: { scrap: 20, gold: 10 }, xp: 22,
      d: 'Построй 12 стен и построек' },
    { id: 'night',  n: 'Пережить ночь', need: 1, type: 'night', reward: { food: 8, elec: 4, gold: 15 }, xp: 30,
      d: 'Доживи до утра' }
  ];

  /* ==================== ЛОКАЦИИ (Locations) ==================== */
  const REGIONS = {
    city:   { n: 'Руины города', d: 'Много металла и электроники.' },
    forest: { n: 'Лес', d: 'Дерево и ягоды.' },
    fields: { n: 'Поля', d: 'Заросли еды.' },
    zone:   { n: 'Промзона', d: 'Хлам и ящики.' },
    swamp:  { n: 'Болото', d: 'Опасные твари, зато добыча богатая.' }
  };
  const REGION_MIX = {
    city:   ['rubble', 'rubble', 'crate', 'crate', 'bush', 'tree'],
    forest: ['tree', 'tree', 'tree', 'bush', 'bush', 'rubble'],
    fields: ['bush', 'bush', 'bush', 'tree', 'rubble', 'crate'],
    zone:   ['rubble', 'rubble', 'crate', 'crate', 'tree', 'bush'],
    swamp:  ['bush', 'tree', 'rubble', 'crate', 'crate', 'bush']
  };
  function regionAt(cx, cy) {
    // неровные границы — локации не выглядят квадратами на карте
    let wob = Math.sin(cx * 0.62) * 1.5 + Math.cos(cy * 0.55) * 1.5 + Math.sin((cx - cy) * 0.33) * 1.1;
    if (wob > 3) wob = 3; else if (wob < -3) wob = -3;
    const dx = cx - CX, dy = cy - CY;
    if (Math.abs(dx) < 10 + wob && Math.abs(dy) < 10 + wob) return 'city';
    const qx = dx + wob * 1.8, qy = dy - wob * 1.8;
    if (qx < 0 && qy < 0) return 'forest';
    if (qx >= 0 && qy < 0) return 'fields';
    if (qx < 0) return 'zone';
    return 'swamp';
  }

  /* ==================== СЮЖЕТ: ЗАПИСКИ ВЫЖИВШИХ ==================== */
  /* Тексты и главы лежат в story.js — их можно править отдельно от кода. */
  const STORY = (typeof window !== 'undefined' && window.STORY) || { chapters: [], notes: [] };

  /* ==================== РЕСУРСНЫЕ ТОЧКИ ==================== */
  /* res — через сколько секунд точка восстанавливается (бесконечный ресурс) */
  const PILES = {
    rubble: { hp: 2, res: 10, yield: { scrap: 4 }, r: 17 },
    tree:   { hp: 3, res: 22, yield: { wood: 3 }, r: 16 },
    bush:   { hp: 2, res: 12, yield: { food: 2 }, r: 14 },
    crate:  { hp: 2, res: 20, yield: { elec: 2 }, r: 15 }
  };
  /* Электроника — редкий ресурс: только из ящиков. Чтобы она не кончилась,
     добавлен «Разборщик»: он перерабатывает хлам в электронику со временем. */
  const RECYCLE = { time: 12, scrap: 3, elec: 1 };

  const Z_TYPES = {
    walker: { hp: 62, spd: 38, dmg: 9,  cd: 0.95, col: '#5d8a55', r: Z_RADIUS },
    runner: { hp: 48, spd: 84, dmg: 7,  cd: 0.75, col: '#9fb04a', r: 11 },
    brute:  { hp: 240, spd: 27, dmg: 24, cd: 1.25, col: '#7b5a8a', r: 16 },
    spitter:{ hp: 74, spd: 33, dmg: 11, cd: 1.6, col: '#a08a3a', r: 13 },
    tank:   { hp: 340, spd: 22, dmg: 26, cd: 1.4, col: '#6b6b8a', r: 17, armor: 0.35 },
    raider: { hp: 150, spd: 48, dmg: 20, cd: 1.0, col: '#c05a4a', r: 13, raider: 1 }
  };

  /* ==================== УТИЛИТЫ ==================== */
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ri = (a, b) => Math.floor(rnd(a, b + 1));
  const pick = a => a[(Math.random() * a.length) | 0];
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ==================== DOM ==================== */
  const dom = {};
  ['game', 'dayLabel', 'waveLabel', 'killLabel', 'hpFill', 'hpText', 'foodFill', 'foodText',
   'powerText', 'powerFill', 'invBar', 'joy', 'joyKnob', 'btnCraft', 'btnHarvest', 'btnAttack', 'hpMeter',
   'btnCloseBuild', 'btnEraseTool', 'buildPanel', 'buildTabs', 'buildList', 'buildHint', 'toast',
   'startOverlay', 'menuOverlay', 'helpOverlay', 'overOverlay', 'overStats', 'btnStart', 'btnContinue',
   'btnStartHelp', 'btnResume', 'btnSave', 'btnReset', 'btnMenuHelp', 'btnCloseHelp', 'btnRestart', 'btnMenu',
   'btnHelp', 'btnSound', 'buildBar', 'buildBarText', 'btnCancelBuild',
   'levelLabel', 'classLabel', 'regionLabel', 'petLabel', 'armorLabel', 'btnBike', 'stabChip',
   'questList', 'classPick', 'btnQuests', 'btnCloseQuests', 'questsOverlay', 'meters',
   'noteChip', 'btnJournal', 'journalOverlay', 'journalList', 'journalStat', 'btnCloseJournal',
   'letterOverlay', 'letterChapter', 'letterDate', 'letterTitle', 'letterText', 'letterAuthor',
   'letterPlace', 'btnCloseLetter', 'finaleOverlay', 'finaleDay', 'finaleText', 'finaleStats',
   'proOverlay', 'proChapter', 'proDate', 'proTitle', 'proText', 'proChoices',
   'btnCloseFinale', 'charOverlay', 'charStats', 'charSlots', 'charBag', 'charBagN', 'charBagCap', 'btnChar',
   'btnCloseChar', 'skillsBar', 'skDash', 'skHeal', 'skDrone', 'skillOverlay', 'skillTree',
   'skillPts', 'btnCloseSkills', 'traitList', 'traitPts', 'perkList',
   'tradeOverlay', 'tradeTitle', 'tradeGold', 'tradeList', 'btnCloseTrade'].forEach(id => { const e = $(id); if (e) dom[id] = e; });

  const canvas = dom.game;
  const ctx = canvas.getContext('2d', { alpha: false });
  let lightCanvas = document.createElement('canvas');
  let lctx = lightCanvas.getContext('2d');
  let W = 0, H = 0, DPR = 1;

  /* ==================== СОСТОЯНИЕ ==================== */
  let devFast = false;
  const state = {    seed: 20261124,
    t: 0, day: 1, time: 60, wave: 0, kills: 0,
    started: false, paused: false, over: false,
    cat: 'walls',
    build: null,            // { item:'wall_wood' } | null
    erase: false,
    inv: { wood: 30, scrap: 25, elec: 2, food: 8, ammo: 30, alloy: 0, isotope: 0 },
    piles: [], rocks: [], structs: [], zombies: [], bullets: [], parts: [], floats: [],
    decals: [], corpses: [], flashes: [], casings: [],   // V: транзиент-визуал, в сейв не попадает
    leaves: [], dust: [],
    occ: new Map(),
    net: { gen: 0, use: 0, cap: 0, energy: 0, powered: true },
    moveTarget: null,
    spawnT: 2,
    shake: 0,
    hitStop: 0, hitZoom: 0,   // V: таймеры кино-эффектов (транзиент)
    hint: '',
    /* прогрессия */
    cls: 'survivor', xp: 0, level: 1,
    pet: null,              // { type, x, y, hp, feedT, atkCd }
    armor: null,            // { type, reduce }
    bike: null,             // { fuelT }
    riding: false,
    quests: {},             // id -> прогресс
    questDone: {},          // id -> true (в этом дне)
    questP: { gather: 0, kills: 0, build: 0, night: 0 },
    region: 'city',
    raidT: 40,
    /* сюжет */
    notes: [],             // записки, которые сейчас лежат на карте
    found: {},             // id записки -> true (найдена)
    radio: false,          // рация построена
    meet: null,            // точка встречи с выжившими { cx, cy }
    met: false,
    equip: { weapon: null, armor: null, trinket: null },  // R1: надетый лут
    bag: [],               // снятый/найденный лут (кап 12)
    loot: [],              // лут, лежащий на земле ({ id, x, y, def })
    lootN: 0,              // счётчик роллов лута — детерминизм для мультиплеера
    sp: 0,                 // R2: очки навыков (+1 за уровень)
    skills: { combat: 0, survival: 0, tech: 0 },  // R2: купленные узлы веток (линейно)
    traits: { STR: 1, PER: 1, END: 1, CHA: 1, INT: 1 },   // этап1: характеристики кампании
    tp: 0,                 // этап1: очки черт (+1 за уровень)
    perks: {},             // этап1: кампанейные перки (id -> true)
    campaign: {},          // этап1: флаги кампании (lazarus_saved и т.п.)
    props: [],             // этап2: тапаемые объекты пролога {id,x,y,kind,used}
    npcs: [],              // этап1: спасённые NPC на базе (наполнение — этап 3 кампании)
    abcd: { dash: 0, heal: 0, drone: 0 },  // R2: КД активных умений
    energyDebt: 0,         // R2: ⚡, потраченное умениями за тик — списывается с батарей в updatePower
    drone: null,           // R2: турель-дрон { a, t, fireT, x, y }
    gold: 0,               // R3: валюта — монеты (не ресурс инвентаря, но чип в RES-каталоге)
    buyN: 0,               // R3: счётчик купленных экземпляров талисмана (у каждого свой id)
    trader: null,          // R3: открытый торговец { def, cx, cy, x, y }
    flash: 0               // вспышка от грома, затухает в render()
  };

  /* ==================== ПОГОДА ====================
     Тип погоды — чистая функция от сидя и номера полусуток:
     мир воспроизводим, сейв погоду не хранит, тесты проверяют детерминизм. */
  function weatherType(seg) {
    const r = mulberry32((state.seed ^ Math.imul(seg + 7, 2654435761)) >>> 0);
    const v = r();
    return v < 0.50 ? 'clear' : v < 0.70 ? 'rain' : v < 0.90 ? 'fog' : 'snow';
  }
  const weather = { cur: 'clear', prev: 'clear', fade: 1, seg: -1 };
  function segNow() {
    return Math.floor(((state.day - 1) * CYCLE + state.time) / (CYCLE / 2));
  }
  function updateWeather(dt) {
    const forced = prologueActive() && state.campaign.prologue.scene < 2 ? 'rain' : null;
    state.__weatherForced = forced;
    if (forced) {
      if (weather.cur !== forced) { weather.prev = weather.cur; weather.cur = forced; weather.fade = 0; }
      if (weather.fade < 1) weather.fade = Math.min(1, weather.fade + dt / 5);
      return;
    }
    const seg = segNow();
    if (seg !== weather.seg) {
      weather.seg = seg;
      const t = weatherType(seg);
      if (t !== weather.cur) { weather.prev = weather.cur; weather.cur = t; weather.fade = 0; }
    }
    if (weather.fade < 1) weather.fade = Math.min(1, weather.fade + dt / 5);
  }
  // интенсивность конкретного типа: новый нарастает, прежний тает
  function weatherAmt(type) {
    if (type === weather.cur) return weather.fade;
    if (type === weather.prev) return 1 - weather.fade;
    return 0;
  }
  function weatherLabel() {
    const a = weatherAmt('rain'), f = weatherAmt('fog'), s = weatherAmt('snow');
    if (s > 0.25) return ' ❄'; if (f > 0.25) return ' 🌫'; if (a > 0.25) return ' 🌧';
    return isNight() ? ' 🌙' : ' ☀';
  }

  /* ==================== АКТИВНЫЕ УМЕНИЯ (R2) ====================
     Тик КД и логика дрона. Дрон кружит вокруг игрока, стреляет по ближнему
     зомби (300px), пули пробивают броню (pierce=true). */
  function updateAbilities(dt) {
    for (const k in state.abcd) if (state.abcd[k] > 0) state.abcd[k] = Math.max(0, state.abcd[k] - dt);
    const d = state.drone;
    if (!d) return;
    d.t -= dt;
    if (d.t <= 0) { state.drone = null; return; }
    d.a += dt * 2.2;
    const px = player.x + Math.cos(d.a) * 46, py = player.y + Math.sin(d.a) * 46;
    d.x = px; d.y = py;
    d.fireT -= dt;
    if (d.fireT <= 0) {
      const z = nearestZombie(px, py, 300);
      if (z) {
        d.fireT = 0.8;
        const dx = z.x - px, dy = z.y - py, len = Math.hypot(dx, dy) || 1;
        shoot(px, py, px + dx / len * 100, py + dy / len * 100, 22 * dmgMul(), 'p', undefined, true);
      }
    }
  }

  /* ==================== ЛУТ (R1) ====================
     Детерминированная генерация: сид мира + номер ролла (lootN в сейве).
     Слоты: weapon(melee/pistol/rifle) / armor / trinket. Редкости: 0..3. */
  const RARITY_NAMES = ['обычное', 'улучшенное', 'продвинутое', 'элитное', 'легендарное'];   // этап1/4: 5 ступеней
  const RARITY_COL = ['#b8c2bc', '#7ec96a', '#5aa7e0', '#b07ae0', '#f0a24a'];
  const LOOT_BASES = {
    melee:   [{ n: 'Дубина', g: 'f', dmg: 40 }, { n: 'Топор', g: 'm', dmg: 46 }, { n: 'Мачете', g: 'n', dmg: 52 }],
    pistol:  [{ n: 'Пистолет', g: 'm', dmg: 30 }, { n: 'Обрез', g: 'm', dmg: 38 }],
    rifle:   [{ n: 'Карабин', g: 'm', dmg: 42 }, { n: 'Винтовка', g: 'f', dmg: 50 }],
    armor:   [{ n: 'Бронежилет', g: 'm', reduce: 0.18, hp: 10 }, { n: 'Кираса', g: 'f', reduce: 0.26, hp: 20 }],
    trinket: [{ n: 'Компас', g: 'm', perk: 'speed' }, { n: 'Жетон', g: 'm', perk: 'xp' }, { n: 'Рюкзак', g: 'm', perk: 'gather' }, { n: 'Линза', g: 'f', perk: 'pickup' }]
  };
  const LOOT_QUAL = { m: ['Ржавый', 'Походный', 'Штурмовой', 'Офицерский'], f: ['Ржавая', 'Походная', 'Штурмовая', 'Офицерская'], n: ['Ржавое', 'Походное', 'Штурмовое', 'Офицерское'] };
  const LOOT_SUFF = ['мародёра', 'снайпера', 'сапёра', 'патруля', 'невидимки', 'танка'];
  const BAG_CAP = 12;      // базовая ёмкость сумки лута (pickLoot/takeOff)
  function bagCap() {      // этап1/4: Логист (легендарная броня) расширяет сумку на 6 слотов (+50% «веса»)
    return BAG_CAP + (state.equip.armor && state.equip.armor.legPerk === 'logist' ? 6 : 0);
  }
  const TRINKET_PERKS = {
    speed:  { n: '+10% скорость ходьбы', v: 0.10 },
    xp:     { n: '+25% опыта', v: 0.25 },
    gather: { n: '+1 ресурс с кучи', v: 1 },
    pickup: { n: '+40% радиус подбора', v: 0.4 },
    lazar:  { n: '+50% опыта', v: 0.5 },    // R3: Медальон Лазаря — фиксированный перк
    virologist: { n: 'Вирусолог: шанс спасти заражённого стадии 2', v: 0.25 }   // этап1/4: эффект — этап 3/4
  };
  function lootRng(n, salt = 0) { return mulberry32((state.seed ^ ((n + 1) * 2246822519 ^ salt)) >>> 0); }
  function genLoot(n, salt = 0) {          // salt=0 — обычная генерация; другая соль отделяет поток лута с убийств
    const r = lootRng(n, salt);
    const rv = r();
    const rarity = rv < 0.58 ? 0 : rv < 0.84 ? 1 : rv < 0.96 ? 2 : rv < 0.995 ? 3 : 4;   // этап1/4: 5 ступеней
    const slots = ['melee', 'pistol', 'rifle', 'armor', 'trinket'];
    const slot = slots[Math.floor(r() * slots.length)];
    const bases = LOOT_BASES[slot];
    const base = bases[Math.floor(r() * bases.length)];
    const m = 1 + rarity * 0.14;                        // +14% за ступень
    const def = { id: 'l' + n, slot, rarity, base: base.n };
    if (slot === 'melee' || slot === 'pistol' || slot === 'rifle') {
      def.stats = { dmg: Math.round(base.dmg * m), rate: +(0.9 + r() * 0.3).toFixed(2) };
    } else if (slot === 'armor') {
      def.stats = { reduce: Math.min(0.5, +(base.reduce * m).toFixed(2)), hp: Math.round(base.hp * m) };
    } else {
      def.perk = base.perk; def.stats = {};
    }
    const q = LOOT_QUAL[base.g || 'm'][Math.min(rarity, 3)];
    const suff = LOOT_SUFF[Math.floor(r() * LOOT_SUFF.length)];
    // этап1/4: trait-бонусы предметов — с «продвинутого» +1 черта, у легендарок две разные.
    // Роллы строго ПОСЛЕ существующих (rarity→slot→base→rate→suff), чтобы не переупорядочивать прежние роли.
    if (rarity >= 2) {
      const t1 = TRAIT_KEYS[Math.floor(r() * TRAIT_KEYS.length)];
      def.stats.traits = { [t1]: 1 };
      if (rarity === 4) {
        let t2 = TRAIT_KEYS[Math.floor(r() * TRAIT_KEYS.length)], g2 = 0;
        while (t2 === t1 && g2++ < 10) t2 = TRAIT_KEYS[Math.floor(r() * TRAIT_KEYS.length)];
        def.stats.traits[t2] = 1;
      }
    }
    // этап1/4: уникальные легендарки — Вирусолог (талисман), Логист (броня: сумка +6, вес), пробой (оружие)
    if (rarity === 4) {
      if (slot === 'trinket') def.perk = 'virologist';
      else if (slot === 'armor') def.legPerk = 'logist';
    }
    // уникальный перк легендарного оружия — пробой (игнор брони цели); броня/талисман усиливаются множителем
    if (rarity === 4 && (slot === 'melee' || slot === 'pistol' || slot === 'rifle')) def.leg = true;
    def.name = rarity >= 3 ? '★ ' + base.n + ' ' + suff : q + ' ' + base.n.toLowerCase() + ' ' + suff;
    def.col = RARITY_COL[rarity];
    return def;
  }
  const LOOT = { gen: genLoot, perk: TRINKET_PERKS, col: RARITY_COL, rarityNames: RARITY_NAMES };
  const LOOT_CHANCE = { walker: 0.02, runner: 0.025, brute: 0.06, spitter: 0.02, tank: 0.10, raider: 0.08 };
  /* R3: шанс монет с зомби по типу; сколько максимум падает за одно убийство (остальные — до 3) */
  const GOLD_CHANCE = { walker: 0.06, runner: 0.06, spitter: 0.06, brute: 0.12, tank: 0.18, raider: 0.16 };
  const GOLD_MAX = { tank: 5, raider: 5 };
  const LOOT_KILL_SALT = 0x9E3779B9;   // соль потока лута с убийств: база не привязана к гейту шанса
  const LOOT_PILE_SALT = 0x5F3759DF;   // соль потока лута с истощённых точек

  LOOT.dropChance = t => (LOOT_CHANCE[t] || 0.02) * perLootMul();   // этап1/2: PER повышает шанс лута

  /* ==================== НАВЫКИ (R2) ====================
     Ветка линейная: узел k открыт при skills[ветка] >= k. Узел 4 каждой ветки = умение. */
  const SKILLS = {
    branches: {
      combat: {
        n: 'Боевая', i: '⚔',
        nodes: [
          { n: '+8% урон', d: 'Ближний и дальний урон +8%.' },
          { n: '+6% скорость атаки', d: 'Перезарядка атак быстрее на 6%.' },
          { n: '+12% дальность', d: 'Дальний бой берёт цель с большего расстояния.' },
          { n: 'Умение: Рывок', d: 'Рывок с неуязвимостью. 3⚡ / КД 8с.' }
        ]
      },
      survival: {
        n: 'Выживание', i: '❤',
        nodes: [
          { n: '+10 ❤ ёмкость', d: 'Максимум здоровья +10.' },
          { n: '−8% голод', d: 'Сытость тратится медленнее.' },
          { n: '+5% броня', d: 'Входящий урон меньше на 5%.' },
          { n: 'Умение: Лечпульс', d: 'Волна лечения вокруг. 6⚡ / КД 20с.' }
        ]
      },
      tech: {
        n: 'Инженерная', i: '🔧',
        nodes: [
          { n: '+10% генерация ⚡', d: 'Панели и генераторы дают больше энергии.' },
          { n: '−10% постройки', d: 'Все постройки дешевле на 10%.' },
          { n: '+15% разборщик', d: 'Разборщик работает быстрее.' },
          { n: 'Умение: Турель-дрон', d: 'Дрон-защитник на 15с. 8⚡ / КД 45с.' }
        ]
      }
    }
  };

  /* Вложение очков: +1 узел в ветку, пассивки узлов применяются тут же.
     Узел 1 выживания — ёмкость ❤ (maxHp растёт сразу; в сейве maxHp уже пишется — пере-применять при загрузке не нужно). */
  function skillAdd(branch) {
    if (!SKILLS.branches[branch]) return false;
    if (state.skills[branch] >= 4) return false;
    if (state.sp <= 0) { toast('Нет очков навыка — качай уровень'); return false; }
    state.skills[branch]++;
    state.sp--;
    if (branch === 'survival' && state.skills.survival === 1) {
      player.maxHp += 10; player.hp = Math.min(player.hp, player.maxHp);   // ёмкость, не хил
    }
    toast('✓ Навык: ' + SKILLS.branches[branch].nodes[state.skills[branch] - 1].n, 2600);
    sfx.build(); updateHUD(); renderSkills();
    return true;
  }
  /* Этап1: характеристики — эффективное значение (база + бонус с надетого эквипа) и трата очков */
  function traitEff(tr) {
    let v = (state.traits && state.traits[tr]) || 1;
    const eq = state.equip || {};
    for (const slot in eq) {
      const d = eq[slot];
      if (d && d.stats && d.stats.traits) v += d.stats.traits[tr] || 0;
    }
    return v;
  }
  function traitAdd(tr) {
    if (!TRAITS[tr]) return false;
    if ((state.traits[tr] || 1) >= TRAIT_MAX) return false;
    if (state.tp <= 0) { toast('Нет очков характеристик — качай уровень'); return false; }
    state.traits[tr] = (state.traits[tr] || 1) + 1;   // симметрично чтению
    state.tp--;
    if (tr === 'END') {
      player.maxHp += 10; player.hp = Math.min(player.hp, player.maxHp);   // ёмкость, не хил
    }
    toast('✓ ' + TRAITS[tr].i + ' ' + TRAITS[tr].n + ': ' + state.traits[tr], 2400);
    sfx.build(); updateHUD(); renderSkills();
    return true;
  }
  /* Этап1/2: множители черт в точках применения (чистые, для тестов) */
  function strMul() { return 1 + (traitEff('STR') - 1) * TRAIT_STEP.STR; }
  function perLootMul() { return 1 + (traitEff('PER') - 1) * TRAIT_STEP.PER; }
  function chaMul() { return 1 - Math.min(CHA_CAP, (traitEff('CHA') - 1) * TRAIT_STEP.CHA); }
  function intMul() { return 1 + (traitEff('INT') - 1) * TRAIT_STEP.INT; }
  function chaPrice(p) { return Math.round(p * chaMul()); }   // единая точка цены торговца

  /* Этап1/3: кампанейные перки — требования к чертам, общий пул sp с ветками R2.
     Эффекты, зависящие от будущих механик (лечение NPC — этап 3, лаборатория — этап 4,
     репутация — этап 5, тёмная зона — этап 6), проводятся на своих этапах. */
  const CAMP_PERKS = {
    first_aid: { n: 'Первая помощь', i: '💉', cost: 1, req: { INT: 2 }, d: 'Лечение заражённого стадии 1: −30% ресурсов и времени' },
    immunity:  { n: 'Иммунитет', i: '🛡', cost: 1, req: { END: 3 }, d: '15% шанс не заразиться при контакте с заражённым' },
    heart:     { n: 'Сердце врача', i: '🫶', cost: 1, req: { CHA: 2, INT: 2 }, d: 'Спасённый на 50% быстрее начинает собирать ресурсы' },
    laborant:  { n: 'Лаборант', i: '🧪', cost: 1, req: { INT: 4 }, d: 'Исследование вируса в лаборатории +25% скорости' },
    diplomat:  { n: 'Дипломат', i: '🤝', cost: 1, req: { CHA: 4 }, d: 'Передача ресурсов поселениям: +25% репутации' },
    darkzone:  { n: 'Тёмная зона', i: '🌑', cost: 1, req: { PER: 3, STR: 3 }, d: 'Смерть в Мёртвом секторе без потери лута' }
  };
  function perkOwned(id) { return !!state.perks[id]; }
  function perkReqOk(id) {
    const r = CAMP_PERKS[id] && CAMP_PERKS[id].req;
    if (!r) return false;
    for (const t in r) if (traitEff(t) < r[t]) return false;
    return true;
  }
  function perkAdd(id) {
    const p = CAMP_PERKS[id];
    if (!p || state.perks[id]) return false;
    if (!perkReqOk(id)) {
      const need = Object.keys(p.req).map(t => TRAITS[t].n + ' ≥ ' + p.req[t]).join(', ');
      toast('Нужны характеристики: ' + need);
      return false;
    }
    if (state.sp < p.cost) { toast('Нет очков навыка — качай уровень'); return false; }
    state.sp -= p.cost;
    state.perks[id] = true;
    toast('✓ Перк: ' + p.n, 2600);
    sfx.build(); updateHUD(); renderSkills();   // обновляет и счётчик sp, и perkList
    return true;
  }
  /* Панель перков кампании — под характеристиками, над деревом R2 */
  function renderPerks() {
    if (!dom.perkList) return;
    dom.perkList.innerHTML = '';
    const col = document.createElement('div');
    col.className = 'sk-col';
    let h = '';
    for (const id in CAMP_PERKS) {
      const p = CAMP_PERKS[id], owned = !!state.perks[id];
      const reqOk = perkReqOk(id);
      const reqTxt = Object.keys(p.req).map(t => TRAITS[t].i + ' ≥ ' + p.req[t]).join(', ');
      h += '<div class="sk-node' + (owned ? ' open' : reqOk ? '' : ' locked') + '">' +
        '<b>' + p.i + ' ' + p.n + '</b><div class="tiny">' + p.d + '</div>' +
        (!owned ? '<div class="tiny">' + reqTxt + '</div>' : '<div class="tiny">✓ изучен</div>') +
        (!owned && reqOk && state.sp >= p.cost ? '<button class="mini-btn" data-perk="' + id + '">Изучить (' + p.cost + ')</button>' : '') +
        '</div>';
    }
    col.innerHTML = h;
    dom.perkList.appendChild(col);
    dom.perkList.querySelectorAll('button[data-perk]').forEach(b => {
      b.onclick = () => perkAdd(b.dataset.perk);
    });
  }
  /* Узел 4 ветки открывает умение (таблица умений и ability() — R2 Task 3) */
  function abOpen(name) {
    return { dash: state.skills.combat >= 4, heal: state.skills.survival >= 4, drone: state.skills.tech >= 4 }[name];
  }
  /* Этап1: панель характеристик — строки с +1 при наличии очков черт */
  function renderTraits() {
    if (!dom.traitList) return;
    if (dom.traitPts) dom.traitPts.textContent = String(state.tp);
    dom.traitList.innerHTML = '';
    const col = document.createElement('div');
    col.className = 'sk-col';
    let h = '';
    for (const tr of TRAIT_KEYS) {
      const t = TRAITS[tr], base = (state.traits[tr] || 1), bonus = traitEff(tr) - base;
      h += '<div class="sk-node"><b>' + t.i + ' ' + t.n + ': ' + base + '</b>' +
        (bonus > 0 ? '<div class="tiny">+' + bonus + ' от экипировки</div>' : '') +
        '<div class="tiny">' + t.d + '</div>' +
        (state.tp > 0 && base < TRAIT_MAX ? '<button class="mini-btn" data-trait="' + tr + '">Вложить +1</button>' : '') +
        '</div>';
    }
    col.innerHTML = h;
    dom.traitList.appendChild(col);
    dom.traitList.querySelectorAll('button[data-trait]').forEach(b => {
      b.onclick = () => traitAdd(b.dataset.trait);
    });
  }

  /* Панель навыков (R2 Task 4): 3 ветки по 4 узла; узел 4 каждой ветки — умение.
     Куплен (skills >= k) → open; следующий (=== k-1) → кнопка «Вложить»; остальное → locked. */
  function renderSkills() {
    if (!dom.skillTree) return;
    renderTraits();
    renderPerks();
    if (dom.skillPts) dom.skillPts.textContent = String(state.sp);
    dom.skillTree.innerHTML = '';
    for (const id in SKILLS.branches) {
      const br = SKILLS.branches[id];
      const col = document.createElement('div');
      col.className = 'sk-col';
      let h = '<div class="sk-head">' + br.i + ' ' + br.n + '</div>';
      br.nodes.forEach((nd, i) => {
        const k = i + 1;
        const bought = state.skills[id] >= k;
        const next = state.skills[id] === k - 1;
        h += '<div class="sk-node' + (bought ? ' open' : next ? '' : ' locked') + '">' +
          '<b>' + nd.n + '</b><div class="tiny">' + nd.d + '</div>' +
          (next ? '<button class="mini-btn" data-branch="' + id + '">Вложить +1</button>' : '') +
          (k === 4 ? '<div class="tiny">💡 умение</div>' : '') +
          '</div>';
      });
      col.innerHTML = h;
      dom.skillTree.appendChild(col);
    }
    dom.skillTree.querySelectorAll('button[data-branch]').forEach(b => {
      b.onclick = () => skillAdd(b.dataset.branch);
    });
  }

  /* Оверлей навыков — идиома char-экрана: пауза, рендер, чтение в тишине */
  function openSkills() {
    renderSkills();
    if (dom.skillOverlay) dom.skillOverlay.classList.remove('hidden');
    state.paused = true;   // дерево смотрят в тишине: мир ждёт
  }
  function closeSkills() {
    if (dom.skillOverlay) dom.skillOverlay.classList.add('hidden');
    state.paused = readingOpen();
  }

  /* Активные умения (узел 4 ветки): тратят ⚡ из сети, у каждого своё КД. */
  const ABILITY = {
    dash:  { n: 'Рывок',        i: '💨', cost: 3, cd: 8 },
    heal:  { n: 'Лечпульс',     i: '💚', cost: 6, cd: 20 },
    drone: { n: 'Турель-дрон',  i: '🛩', cost: 8, cd: 45 }
  };
  function ability(name) {
    if (state.over) return false;                      // после смерти умения недоступны
    const a = ABILITY[name];
    if (!a || !abOpen(name)) return false;
    if (state.abcd[name] > 0) return false;
    if (state.net.energy < a.cost) { toast('Нет энергии: нужно ' + a.cost + '⚡'); return false; }
    state.net.energy -= a.cost;
    state.energyDebt += a.cost;   // дренаж батарей в ближайший тик updatePower
    state.abcd[name] = a.cd;
    if (name === 'dash') {
      player.dashT = 0.22;                                   // ×3 скорость на 0.22с — применяет updatePlayer
      player.invuln = Math.max(player.invuln, 0.35);
      addParts(player.x, player.y, 8, '#9fd4ff');
    } else if (name === 'heal') {
      player.hp = Math.min(player.maxHp, player.hp + 25);
      addFloat(player.x, player.y, '+25 ❤', '#7ee08a');
      addParts(player.x, player.y, 10, '#7ee08a');
    } else if (name === 'drone') {
      state.drone = { a: player.face, t: 15, fireT: 0, x: player.x, y: player.y };
    }
    sfx.build();
    return true;
  }

  /* ==================== ТОРГОВЦЫ (R3) ====================
     НПС стоят на seeded-позициях (сид + соль): тот же сид — те же торговцы на тех же местах.
     В сейв не пишутся — восстанавливаются от сида. Скан учитывает только статичный мир
     (камни и точки ресурсов), иначе место торговца зависело бы от порядка постройки игрока. */
  const TRADERS = [
    { id: 'scav', n: 'Мародёр города', i: '🎒', region: 'city', salt: 0x5411, jacket: '#7a5a3a',
      goods: [{ id: 'alloy', n: '🔩 Сплав', d: 'Крепкий металл. Из него делают бетонные стены.', price: 40 }] },
    { id: 'mech', n: 'Механик промзоны', i: '🔧', region: 'zone', salt: 0x4D22, jacket: '#4a6f7a',
      goods: [{ id: 'isotope', n: '☢ Изотоп', d: 'Стекло для ядерного генератора. Опасно, но прибыльно.', price: 90 }] },
    { id: 'camp', n: 'Северный лагерь', i: '⛺', camp: 1, jacket: '#6f7a4a',
      goods: [
        { id: 'alloy', n: '🔩 Сплав', d: 'Крепкий металл. Из него делают бетонные стены.', price: 40 },
        { id: 'isotope', n: '☢ Изотоп', d: 'Стекло для ядерного генератора. Опасно, но прибыльно.', price: 90 },
        { id: 'lazar', n: '💠 Медальон Лазаря', d: 'Легендарный талисман: +50% опыта.', price: 250 },
        { id: 'respec', n: '♻️ Сброс навыков', d: 'Возвращает все очки навыков, ветки обнуляются.', price: 120 }
      ] }
  ];
  /* Легендарный талисман лагеря: перк фиксированный, не роллится. этап1/4: ступень 4 = «легендарное» */
  const LAZAR = { id: 'lazar', slot: 'trinket', rarity: 4, name: '💠 Медальон Лазаря',
                  perk: 'lazar', stats: {}, col: RARITY_COL[4], base: 'Медальон' };
  function traderStaticBlocked(cx, cy) {
    for (const r of state.rocks) if (r.x === cx && r.y === cy) return true;
    for (const p of state.piles) if (p.x === cx && p.y === cy) return true;
    for (const n of state.notes) if (n.cx === cx && n.cy === cy) return true;   // не заслоняем записку
    return false;
  }
  function traderCell(tr) {
    if (tr.camp) return state.meet ? { cx: state.meet.cx, cy: state.meet.cy } : null;
    const r = mulberry32((state.seed ^ tr.salt) >>> 0);
    for (let i = 0; i < 4000; i++) {
      const cx = 4 + Math.floor(r() * (WORLD_W - 8));
      const cy = 4 + Math.floor(r() * (WORLD_H - 8));
      if (regionAt(cx, cy) !== tr.region) continue;
      if (traderStaticBlocked(cx, cy)) continue;
      const dx = cx - CX, dy = cy - CY;
      if (dx * dx + dy * dy < 7 * 7) continue;      // не вплотную к базе
      return { cx, cy };
    }
    return null;
  }
  let traderCache = null, traderKey = '';
  function traders() {
    if (prologueActive()) return [];   // этап2/р1.1: торговцев нет на стартовой трассе
    const key = state.seed + '|' + (state.met ? 1 : 0) + '|' + (state.meet ? state.meet.cx + ',' + state.meet.cy : '-');
    if (traderKey !== key) {
      traderKey = key;
      traderCache = [];
      for (const tr of TRADERS) {
        if (tr.camp && (!state.met || !state.meet)) continue;   // лагерь — только после эпилога
        const cell = traderCell(tr);
        if (!cell) continue;
        traderCache.push({ def: tr, cx: cell.cx, cy: cell.cy,
                           x: (cell.cx + 0.5) * TILE, y: (cell.cy + 0.5) * TILE });
      }
    }
    return traderCache;
  }
  function nearestTrader(wx, wy, maxD) {
    let best = null, bd = maxD * maxD;
    for (const tr of traders()) {
      const dx = tr.x - wx, dy = tr.y - wy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = tr; }
    }
    return best;
  }
  function traderAtCell(cx, cy) {
    for (const tr of traders()) if (tr.cx === cx && tr.cy === cy) return tr;
    return null;
  }
  /* Сброс навыков (респек за монеты): возвращает только очки, потраченные на 3 ветки R2.
     Узел 1 выживания давал +10 ❤ ёмкости — откатываем её.
     Кампанейные перки (state.perks) не трогает — иначе дюп очков. */
  function resetSkills() {
    let spent = 0;
    for (const b in state.skills) spent += state.skills[b] || 0;
    state.sp += spent;
    if (state.skills.survival >= 1) {
      player.maxHp = Math.max(100, player.maxHp - 10);
      player.hp = Math.min(player.hp, player.maxHp);
    }
    state.skills = { combat: 0, survival: 0, tech: 0 };
    state.abcd = { dash: 0, heal: 0, drone: 0 };
    state.drone = null;
  }
  /* --- торговый оверлей (идиома журнала: пауза, readingOpen, Escape) --- */
  function openTrade(tr) {
    state.trader = tr;
    renderTrade(tr);
    if (dom.tradeOverlay) dom.tradeOverlay.classList.remove('hidden');
    state.paused = true;
  }
  function closeTrade() {
    if (dom.tradeOverlay) dom.tradeOverlay.classList.add('hidden');
    state.trader = null;
    state.paused = readingOpen();
  }
  function renderTrade(tr) {
    if (!dom.tradeList) return;
    dom.tradeTitle.textContent = tr.def.i + ' ' + tr.def.n;
    dom.tradeGold.textContent = 'Твои монеты: ' + state.gold + ' 🪙';
    dom.tradeList.innerHTML = '';
    for (const g of tr.def.goods) {
      const row = document.createElement('div');
      row.className = 'trade-item';
      const info = document.createElement('div');
      info.className = 'trade-info';
      info.innerHTML = '<b>' + g.n + '</b><br><span class="tiny">' + g.d + '</span>';
      row.appendChild(info);
      const b = document.createElement('button');
      b.className = 'mini-btn';
      b.innerHTML = '🪙 ' + chaPrice(g.price);   // этап1/2: скидка харизмы
      b.disabled = state.gold < chaPrice(g.price);
      b.onclick = () => { buyGood(tr, g); };
      row.appendChild(b);
      dom.tradeList.appendChild(row);
    }
  }
  function buyGood(tr, g) {
    const price = chaPrice(g.price);
    if (state.gold < price) { toast('🪙 Не хватает монет: нужно ' + price); return false; }
    if (g.id === 'respec') {
      state.gold -= price;
      resetSkills();
      toast('♻️ Навыки сброшены — очки вернулись', 2800);
      sfx.build();
      renderTrade(tr); updateHUD();
      return true;
    }
    if (g.id === 'lazar') {
      if (state.bag.length >= bagCap()) { toast('Сумка полна (' + bagCap() + ') — продай лишнее'); return false; }
      state.gold -= price;
      state.buyN++;   // у каждого экземпляра свой id — иначе надевание уносит оба из сумки
      state.bag.push(Object.assign({}, LAZAR, { id: 'lazar' + state.buyN }));
      toast('💠 Куплена Медальон Лазаря! Надень в персонаже', 3000);
      sfx.pick();
      renderTrade(tr); updateHUD();
      return true;
    }
    state.gold -= price;
    state.inv[g.id] = (state.inv[g.id] || 0) + 1;
    toast('Куплено: ' + g.n, 2200);
    sfx.pick();
    renderTrade(tr); updateHUD();
    return true;
  }

  const player = {
    x: 0, y: 0, r: 13, hp: 100, maxHp: 100, food: 100, face: -Math.PI / 2,
    atkCd: 0, invuln: 0, swing: 0, step: 0, hurtT: 0, moving: false, dashT: 0, impactT: 0   // V: импакт замаха
  };
  const cam = { x: 0, y: 0 };
  const keys = {};
  const input = { joy: { x: 0, y: 0 }, attack: false, harvest: false };

  /* ==================== ЗВУК ==================== */
  const sfx = {
    ac: null, on: true,
    init() {
      if (!this.ac) { try { this.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
      if (this.ac && this.ac.state === 'suspended') this.ac.resume();
    },
    blip(f, d, type, v) {
      if (!this.on || !this.ac) return;
      const c = this.ac, o = c.createOscillator(), g = c.createGain();
      o.type = type || 'square'; o.frequency.value = f;
      g.gain.value = v || 0.04;
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + d);
      o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + d);
    },
    shot() { this.blip(240, 0.07, 'square', 0.03); },
    hit() { this.blip(130, 0.09, 'sawtooth', 0.035); },
    die() { this.blip(70, 0.22, 'sawtooth', 0.03); },
    build() { this.blip(420, 0.08, 'triangle', 0.03); },
    hurt() { this.blip(90, 0.16, 'square', 0.05); },
    pick() { this.blip(700, 0.05, 'triangle', 0.025); },

    /* ---- амбиент мира: чистый WebAudio-синтез, без файлов ---- */
    amb: null,
    noiseBuf() {
      if (this._nb) return this._nb;
      const c = this.ac, b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this._nb = b; return b;
    },
    loopNode(filterHz, q) {
      const c = this.ac;
      const src = c.createBufferSource(); src.buffer = this.noiseBuf(); src.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterHz; f.Q.value = q || 0.8;
      const g = c.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(this.amb); src.start();
      return g;
    },
    ambInit() {
      if (this.amb || !this.ac) return;
      this.amb = this.ac.createGain(); this.amb.gain.value = this.on ? 1 : 0;
      this.amb.connect(this.ac.destination);
      this.windG = this.loopNode(360, 0.6);      // ветер: глухой шум
      this.rainG = this.loopNode(2400, 0.4);    // дождь: шипящий шум
    },
    ambTick(dt, rain, fog, wind, night, clear, reg) {
      if (!this.ac) return;
      this.ambInit();
      if (!this.amb) return;
      this.amb.gain.value = this.on ? 1 : 0;
      if (!this.on) return;
      const t = this.ac.currentTime;
      // ветер: дышит по LFO, усиливается в непогоду; в лесу шум листвы громче
      const wBase = 0.010 + rain * 0.012 + fog * 0.006 + (reg === 'forest' ? 0.008 : 0);
      this.windG.gain.value = Math.max(0, wBase * (0.6 + 0.4 * Math.sin(t * 0.5) + wind * 0.25));
      // дождь: громкость = интенсивность дождя
      this.rainG.gain.value = rain * 0.05;
      // птицы: день, ясно, не в городе гуще всего
      if (clear > 0.5 && !night && rain < 0.2) {
        this.birdT = (this.birdT || 0) - dt;
        if (this.birdT <= 0) { this.birdT = 2.5 + Math.random() * (reg === 'city' ? 9 : 3.5); this.chirp(); }
      }
      // сверчки: ночью и без дождя
      if (night && rain < 0.2) {
        this.crT = (this.crT || 0) - dt;
        if (this.crT <= 0) { this.crT = 1.6 + Math.random() * 2.4; this.cricket(); }
      }
      // гром: только в сильный дождь, редкий раскат
      if (rain > 0.7) {
        this.thT = (this.thT || 12 + Math.random() * 20) - dt;
        if (this.thT <= 0) { this.thT = 20 + Math.random() * 20; this.thunder(); state.flash = 0.9; }
      }
    },
    chirp() {
      const c = this.ac, t0 = c.currentTime;
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const o = c.createOscillator(), g = c.createGain();
        const f0 = 2300 + Math.random() * 1400, st = t0 + i * (0.09 + Math.random() * 0.05);
        o.type = 'sine';
        o.frequency.setValueAtTime(f0, st);
        o.frequency.exponentialRampToValueAtTime(f0 * (1.25 + Math.random() * 0.3), st + 0.05);
        g.gain.setValueAtTime(0, st);
        g.gain.linearRampToValueAtTime(0.014, st + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, st + 0.07);
        o.connect(g); g.connect(this.amb); o.start(st); o.stop(st + 0.09);
      }
    },
    cricket() {
      const c = this.ac, t0 = c.currentTime;
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle'; o.frequency.value = 4200 + Math.random() * 500;
      g.gain.value = 0;
      for (let i = 0; i < 6; i++) {          // стрекот: пачка коротких пульсов
        const st = t0 + i * 0.055;
        g.gain.setValueAtTime(0, st);
        g.gain.linearRampToValueAtTime(0.010, st + 0.015);
        g.gain.linearRampToValueAtTime(0.001, st + 0.045);
      }
      o.connect(g); g.connect(this.amb); o.start(t0); o.stop(t0 + 0.4);
    },
    thunder() {
      const c = this.ac, t0 = c.currentTime;
      const src = c.createBufferSource(); src.buffer = this.noiseBuf();
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 120;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.09, t0 + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.4);
      src.connect(f); f.connect(g); g.connect(this.amb);
      src.start(t0); src.stop(t0 + 2.5);
      const o = c.createOscillator(), g2 = c.createGain();  // подземный гул
      o.type = 'sine'; o.frequency.value = 46;
      g2.gain.setValueAtTime(0.05, t0);
      g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.0);
      o.connect(g2); g2.connect(this.amb); o.start(t0); o.stop(t0 + 2.1);
    }
  };

  /* ==================== ТОСТЫ ==================== */
  let toastT = 0;
  function toast(msg, ms) {
    const el = document.createElement('div');
    el.className = 'toast'; el.textContent = msg;
    dom.toast.appendChild(el);
    setTimeout(() => el.remove(), ms || 1600);
  }

  /* ==================== ГЕНЕРАЦИЯ МИРА ==================== */
  const ground = document.createElement('canvas');
  const gctx = ground.getContext('2d');
  const miniTerrain = document.createElement('canvas');
  const MINI_COL = { city: '#57535c', forest: '#33502f', fields: '#5b5a37', zone: '#423c34', swamp: '#2c3d31' };

  function generateWorld(seed) {
    const r = mulberry32(seed);
    // целое из seeded-генератора: мир должен воспроизводиться по сиду,
    // иначе сохранение не найдёт свои точки после перезагрузки
    const riS = (a, b) => a + Math.floor(r() * (b - a + 1));
    ground.width = WORLD_PX; ground.height = WORLD_PX;
    ART.paintGround(gctx, WORLD_PX, WORLD_PX, TILE, regionAt, r);

    // мини-карта местности (1 пиксель = 1 клетка)
    miniTerrain.width = WORLD_W; miniTerrain.height = WORLD_H;
    const mtc = miniTerrain.getContext('2d');
    for (let y = 0; y < WORLD_H; y++) {
      for (let x = 0; x < WORLD_W; x++) {
        mtc.fillStyle = MINI_COL[regionAt(x, y)] || '#333';
        mtc.fillRect(x, y, 1, 1);
      }
    }

    state.piles = []; state.rocks = []; state.structs = []; state.occ.clear();

    // Этап 2: пролог — вместо дома машина-остов (старые сейвы уже несут дом в structs)
    const cx = CX, cy = CY;
    if (prologueActive()) {
      addStruct('car_wreck', cx, cy, 1);
    } else {
      const R = 3;
      for (let x = cx - R; x <= cx + R; x++) {
        for (let y = cy - R; y <= cy + R; y++) {
          const edge = (x === cx - R || x === cx + R || y === cy - R || y === cy + R);
          if (!edge) continue;
          if (y === cy - R && x >= cx - 1 && x <= cx + 1) continue; // проём
          addStruct('wall_wood', x, y, 1);
        }
      }
      addStruct('door', cx, cy - R, 1);
    }

    // Ресурсные точки — тип зависит от локации. Плотность держим прежней (≈0.9% клеток)
    const isPro = prologueActive();   // этап2/р1.1: стартовая локация — трасса, у машины чисто
    const pileCount = Math.round(WORLD_W * WORLD_H * 0.056);
    for (let i = 0; i < pileCount; i++) {
      const x = riS(1, WORLD_W - 2), y = riS(1, WORLD_H - 2);
      const near = Math.abs(x - cx) < (isPro ? 10 : 6) && Math.abs(y - cy) < (isPro ? 10 : 6);
      if (near) continue;
      if (state.occ.has(x + ',' + y)) continue;
      const mix = REGION_MIX[regionAt(x, y)];
      const t = mix[(r() * mix.length) | 0];
      state.piles.push({ x, y, t, hp: PILES[t].hp, dead: 0 });
    }
    // Стартовые ресурсы у дома (в прологе трасса — без стартовых куч)
    if (!isPro) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        state.piles.push({ x: cx + Math.round(Math.cos(a) * 5), y: cy + Math.round(Math.sin(a) * 5),
          t: i % 2 ? 'rubble' : 'tree', hp: PILES[i % 2 ? 'rubble' : 'tree'].hp, dead: 0 });
      }
    }
    // Камни-препятствия
    for (let i = 0; i < Math.round(WORLD_W * WORLD_H * 0.011); i++) {
      const x = riS(1, WORLD_W - 2), y = riS(1, WORLD_H - 2);
      if (Math.abs(x - cx) < (isPro ? 10 : 7) && Math.abs(y - cy) < (isPro ? 10 : 7)) continue;
      if (state.occ.has(x + ',' + y)) continue;
      state.rocks.push({ x, y, r: 13 + r() * 6 });
    }

    player.x = (cx + 0.5) * TILE; player.y = (cy + 1.5) * TILE;
    player.hp = player.maxHp; player.food = 100;
    // записки, которые уже появились по сюжету, ложатся на карту
    syncNotes();
  }

  /* ==================== СТРУКТУРЫ ==================== */
  function addStruct(type, x, y, built) {
    const it = ITEMS[type];
    const s = { type, x, y, hp: it.hp, maxHp: it.hp, built: built === undefined ? 1 : built, cool: 0, powered: false, seed: Math.random() * 10 };
    state.structs.push(s);
    state.occ.set(x + ',' + y, s);
    return s;
  }
  function structAt(x, y) { return state.occ.get(x + ',' + y); }
  function removeStruct(s) {
    const i = state.structs.indexOf(s);
    if (i >= 0) state.structs.splice(i, 1);
    state.occ.delete(s.x + ',' + s.y);
    if (s.type === 'radio_st') { state.radio = false; state.meet = null; }
    // pickMeetCell() детерминирован: перестановка рации вернёт ту же точку встречи
  }
  const isSolidCell = (x, y) => {
    if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return true;
    const s = structAt(x, y);
    if (s && ITEMS[s.type].solid) return true;
    for (const r of state.rocks) if (r.x === x && r.y === y) return true;
    return false;
  };
  function pileAt(x, y) {
    for (const p of state.piles) if (p.x === x && p.y === y && !p.dead) return p;
    return null;
  }

  /* ==================== КОЛЛИЗИИ ==================== */
  function collide(e) {
    const cx = Math.floor(e.x / TILE), cy = Math.floor(e.y / TILE);
    e.blockedBy = null;
    for (let y = cy - 1; y <= cy + 1; y++) {
      for (let x = cx - 1; x <= cx + 1; x++) {
        if (!isSolidCell(x, y)) continue;
        const tx = x * TILE, ty = y * TILE;
        const nx = clamp(e.x, tx, tx + TILE), ny = clamp(e.y, ty, ty + TILE);
        let dx = e.x - nx, dy = e.y - ny;
        let d2 = dx * dx + dy * dy;
        if (d2 >= e.r * e.r) continue;
        if (d2 < 0.0001) {
          // центр внутри тайла — выталкиваем по минимальной оси
          const l = e.x - tx, rr = tx + TILE - e.x, t = e.y - ty, b = ty + TILE - e.y;
          const m = Math.min(l, rr, t, b);
          if (m === l) e.x = tx - e.r; else if (m === rr) e.x = tx + TILE + e.r;
          else if (m === t) e.y = ty - e.r; else e.y = ty + TILE + e.r;
        } else {
          const d = Math.sqrt(d2), push = e.r - d;
          e.x += (dx / d) * push; e.y += (dy / d) * push;
        }
        const s = structAt(x, y);
        if (s) e.blockedBy = s;
      }
    }
  }

  /* ==================== ЭЛЕКТРОСЕТЬ ==================== */
  function updatePower(dt) {
    // компоненты связности по соседним клеткам
    const seen = new Set();
    let gen = 0, use = 0, cap = 0, energy = 0, powered = true;
    for (const s of state.structs) {
      if (seen.has(s)) continue;
      const comp = [];
      const stack = [s];
      seen.add(s);
      while (stack.length) {
        const c = stack.pop(); comp.push(c);
        const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const [dx, dy] of nb) {
          const n = structAt(c.x + dx, c.y + dy);
          if (n && !seen.has(n)) { seen.add(n); stack.push(n); }
        }
      }
      let cGen = 0, cUse = 0, cCap = 0, cEnergy = 0;
      for (const c of comp) {
        const it = ITEMS[c.type];
        if (it.power > 0) {
          if (c.type === 'solar') cGen += isNight() ? 0 : it.power * powerMul();
          else if (c.type === 'generator') cGen += (state.inv.wood > 0 ? it.power : 0);
          else cGen += it.power;
        }
        if (it.power < 0) cUse += -it.power;
        if (it.cap) { cCap += it.cap * capMul(); cEnergy += c.energy || 0; }
      }
      cGen *= 1 + (state.skills.tech >= 1 ? 0.10 : 0);   // R2: узел 1 теха — множитель ко всем источникам кластера
      // батареи заряжаются из избытка, и разряжаются при дефиците
      const bal = comp.filter(c => ITEMS[c.type].cap);
      if (cGen > cUse) {
        let surplus = (cGen - cUse) * dt;
        for (const b of bal) {
          const room = ITEMS[b.type].cap * capMul() - (b.energy || 0);
          const add = Math.min(room, surplus);
          b.energy = (b.energy || 0) + add; surplus -= add;
        }
      } else if (cGen < cUse) {
        let deficit = (cUse - cGen) * dt;
        for (const b of bal) {
          const take = Math.min(b.energy || 0, deficit);
          b.energy = (b.energy || 0) - take; deficit -= take;
        }
      }
      let e2 = 0; for (const b of bal) e2 += b.energy || 0;
      // умения списывают ⚡ с батарей: накопленный энергодолг дренит заряд кластера
      if (state.energyDebt > 0 && bal.length) {
        let debt = state.energyDebt, drained = 0;
        for (const b of bal) {
          const take = Math.min(b.energy || 0, debt);
          b.energy -= take; debt -= take; drained += take;
          if (debt <= 0) break;
        }
        state.energyDebt = debt;   // недосписанное ждёт зарядки батарей
        e2 -= drained;
      }
      const ok = (cGen + e2) >= cUse;
      for (const c of comp) c.powered = ok;
      gen += cGen; use += cUse; cap += cCap; energy += e2;
      if (!ok) powered = false;
    }
    state.net = { gen, use, cap, energy, powered };
    // генераторы едят дерево
    genFuelT -= dt;
    if (genFuelT <= 0) {
      genFuelT = 15;
      for (const s of state.structs) if (s.type === 'generator' && state.inv.wood > 0) state.inv.wood--;
    }
  }
  let genFuelT = 15;

  const isNight = () => state.time >= DAY_LEN;
  /* ==================== ЭТАП 2: ПРОЛОГ «47-й КИЛОМЕТР» ====================
     Сценарный режим поверх мира: state.campaign.prologue { scene:0..4, found, doorTaps,
     bleed, sceneT, groanT, fade, boom, armBandage, it:{medkit,bandage,antibiotic} }.
     Гард мира — в updateWaves/updatePlayer/hurtPlayer; пропсы — state.props. */
  function prologueActive() { return !!(state.campaign && state.campaign.prologue); }
  function carPos() { return { x: (CX + 0.5) * TILE, y: (CY + 0.5) * TILE }; }
  /* тексты пропсов сцены 0 */
  const PRO_TXT = {
    radio: { chapter: 'Ночь. Кабина', title: '📻 Радио', text: '…сиг… …Северогорск закрыт на карантин… не подъезжайте к центру… …повторяю… …сиг…' },
    phone: { chapter: 'Ночь. Кабина', title: '📱 Телефон', text: '«Ты уже выехал?»\n«Катя спрашивает, когда ты приедешь»\n«Дорогу на Северогорск перекрыли — езжай через 47-й километр»' },
    pass:  { chapter: 'Ночь. Кабина', title: '🪪 Пропуск', text: '«Вектор-4». Соколов А.В.\nДоступ: уровень 3.' },
    case:  { chapter: 'Ночь. Кабина', title: '🧰 Кейс', text: 'Служебный. Пломба целая — не открывался.' }
  };
  function spawnScene0Props() {
    const c = carPos();
    const offs = { radio: [-2.2, 0.4], phone: [1.9, 1.1], pass: [0.6, -1.8], case: [-1.2, 2.0] };
    for (const k in offs) {
      state.props.push({ id: k, kind: k, x: c.x + offs[k][0] * TILE, y: c.y + offs[k][1] * TILE, used: false });
    }
  }
  function newCampaign() {
    return { stability: 50, lazarus: null,
      prologue: { scene: 0, sceneT: 0, found: {}, doorTaps: 0, bleed: false, groanT: 0, fade: 0, boom: false, armBandage: false,
        it: { medkit: 0, bandage: 0, antibiotic: 0 } } };
  }
  function addStability(d) {
    state.campaign.stability = Math.max(0, Math.min(100, (state.campaign.stability == null ? 50 : state.campaign.stability) + d));
    updateHUD();
  }
  /* showDialog — единый бумажный диалог пролога: заголовок, текст, кнопки-выборы.
     choice.need() false → кнопка гаснет с подсказкой чего не хватает. */
  function showDialog(o) {
    dom.proChapter.textContent = o.chapter || '';
    dom.proDate.textContent = '47-й километр';
    dom.proTitle.textContent = o.title || '';
    dom.proText.textContent = o.text || '';
    dom.proChoices.innerHTML = '';
    for (const c of (o.choices || [{ label: 'Понятно' }])) {
      const b = document.createElement('button');
      const ok = !c.need || c.need();
      b.className = ok ? 'ghost' : 'ghost poor';
      b.innerHTML = c.label + (ok ? '' : '<div class="tiny">' + (c.needTxt || 'Недоступно') + '</div>');
      b.onclick = () => {
        if (!ok) { toast(c.needTxt || 'Не хватает предметов', 2200); return; }
        closeDialog();
        if (c.act) c.act();
      };
      dom.proChoices.appendChild(b);
    }
    dom.proOverlay.classList.remove('hidden');
    state.paused = true;
  }
  function closeDialog() {
    dom.proOverlay.classList.add('hidden');
    state.paused = readingOpen();
    const pr = state.campaign && state.campaign.prologue;
    if (pr && pr.pendingScene) { const n = pr.pendingScene; pr.pendingScene = null; enterScene(n); }
  }
  function openCarHub() {
    showDialog({
      chapter: 'Хаб', title: '🚗 Машина — твой дом теперь',
      text: 'Стадия 0: «Остов» — укрытие готово.\n\nПуть машины:\n• Каркас: ⚙ Металл ×40 + 🔩 Сплав ×5 + 🪙 800\n• «На колёсах» — ходьба по трассе\n• «Броневик» — финальная броня кабины\n\n(Материалы и работы появятся в Этапе 5+)',
      choices: [{ label: 'Понятно' }]
    });
  }
  function showHub() {
    showDialog({
      chapter: 'День 1', title: '🚗 Машина — твой дом теперь',
      text: 'Остов — укрытие на первую ночь.\n\nДальше (Этап 5+):\n• Каркас: ⚙ Металл ×40 + 🔩 Сплав ×5 + 🪙 800\n• «На колёсах» — машина поедет по трассе\n• «Броневик» — финальная стадия\n\nРемесло, навыки и торговцы — как раньше.',
      choices: [{ label: 'Освоиться', act: exitPrologue }]
    });
  }
  function exitPrologue() {
    state.campaign.prologue = null;
    state.props = state.props.filter(p => p.kind === 'lazSaved');   // спутник остаётся, пролог-пропсы уходят
    if (state.campaign.lazarus === 'left') { const c = carPos(); addDecal(c.x, c.y, 26, '#5a2a22'); }
    toast('🏜 Песочница. Готовься: ночью придёт волна', 3200);
    buildInv(); updateHUD(); save();
  }
  function nearestProp(wx, wy, maxD) {
    let best = null, bd = maxD * maxD;
    for (const p of state.props) {
      const dx = p.x - wx, dy = p.y - wy, d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = p; }
    }
    return best;
  }
  function tapProp(p) {
    const pr = state.campaign.prologue;
    if (!pr) return;
    if (p.used && p.kind !== 'lazarus' && p.kind !== 'lazarSaved') return;
    if (PRO_TXT[p.kind]) {
      p.used = true; pr.found[p.id] = true;
      if (['radio', 'phone', 'pass', 'case'].every(k => pr.found[k])) pr.pendingScene = 1;   // закрытие диалога (кнопкой/Esc) уведёт в сцену 1
      const txt = PRO_TXT[p.kind];
      showDialog({ chapter: txt.chapter, title: txt.title, text: txt.text, choices: [{ label: 'Спрятать' }] });
      return;
    }
    if (p.kind === 'door') {
      if (pr.found.out) return;
      pr.doorTaps++;
      const msg = ['Дверь заклинила…', 'Ещё раз — с разбега!', 'Хвать!.. Открылось.'];
      toast(msg[Math.min(2, pr.doorTaps - 1)], 1800);
      if (pr.doorTaps >= 3) { p.used = true; pr.found.out = true; }
      return;
    }
    if (p.kind === 'glove') {
      if (p.used) return;
      p.used = true; pr.found.glove = true;
      pr.it.medkit++; pr.it.bandage++;
      toast('📦 Аптечка и бинт — в инвентарь', 2400);
      buildInv(); return;
    }
    if (p.kind === 'lazarus') {
      if (pr.scene === 2 && pr.bleed) { toast('🩹 Сначала перевяжи себя — бинт в инвентаре', 2400); return; }
      if (pr.scene === 3) lazarusDialog();
      return;
    }
    if (p.kind === 'lazCase') {
      if (p.used) return;
      p.used = true; pr.found.lazCase = true;
      pr.it.antibiotic++;
      toast('🧳 Полевой антибиотик', 2200);
      buildInv(); return;
    }
    if (p.kind === 'lazSaved') {
      toast('🧍 Лазарев: «Я припомню, Соколов. Долг есть долг»', 2400);
      return;
    }
    // ветки сцен 2–9 добавляются в Tasks 7–9
  }
  /* бинт: двухшаговый тап — чип в инвентаре → тап по полосе здоровья */
  function bandageArm() {
    const pr = state.campaign.prologue;
    if (!pr || (pr.it.bandage || 0) <= 0 || pr.bleed === false) return;
    pr.armBandage = true;
    document.getElementById('meters').classList.add('armed');
    toast('🩹 Теперь тапни по полосе здоровья', 2200);
  }
  function bandageApply() {
    const pr = state.campaign.prologue;
    if (!pr || !pr.armBandage || (pr.it.bandage || 0) <= 0) return;
    pr.armBandage = false; pr.it.bandage--;
    pr.bleed = false; pr.found.bandage = true;
    player.hp = Math.min(player.maxHp, player.hp + 20);
    document.getElementById('meters').classList.remove('armed');
    toast('🩹 Кровотечение остановлено. +20 ❤', 2400);
    buildInv(); updateHUD();
  }
  function lazarusDialog() {
    const pr = state.campaign.prologue;
    showDialog({
      chapter: 'Дилемма', title: '🧍 Лазарев, инженер «Вектора»',
      text: 'Он держится за разбитую ногу: «Соколов… не проходи мимо… антибиотик у меня в кейсе… достань, ради бога…»',
      choices: [
        { label: '💉 Спасти', need: () => pr.it.medkit >= 1 && pr.it.antibiotic >= 1,
          needTxt: 'Нужны: аптечка + антибиотик из кейса Лазарева', act: lazarusSave },
        { label: '🔫 Добить', act: lazarusKill },
        { label: '🚶 Уйти', act: lazarusLeave }
      ]
    });
  }
  function lazarusSave() {
    const pr = state.campaign.prologue;
    pr.it.medkit--; pr.it.antibiotic--;
    state.campaign.lazarus = 'saved'; addStability(15);
    state.props = state.props.filter(p => p.kind !== 'lazarus' && p.kind !== 'lazCase');
    const c = carPos();
    state.props.push({ id: 'lazSaved', kind: 'lazSaved', x: c.x + 1.6 * TILE, y: c.y + 1.2 * TILE, used: false });
    toast('💉 Лазарев перевязан. «Долг верну, Соколов» · 🫀 +15', 3200);
    buildInv(); enterScene(4);
  }
  function lazarusKill() {
    state.campaign.lazarus = 'killed'; addStability(-20);
    const lz = state.props.find(p => p.kind === 'lazarus');
    const x = lz.x, y = lz.y;
    state.props = state.props.filter(p => p !== lz);
    state.loot.push({ id: 'k_pistol', x: x + 12, y, def: { id: 'k_pistol', slot: 'pistol', rarity: 0, base: 'Пистолет', stats: { dmg: 30, rate: 1 }, name: 'Пистолет Лазарева', col: '#c8c8c8' } });
    state.loot.push({ id: 'k_coat', x: x - 12, y: y + 8, def: { id: 'k_coat', slot: 'armor', rarity: 0, base: 'Халат', stats: { reduce: 0.12, hp: 8 }, name: 'Халат Лазарева', col: '#c8c8c8' } });
    toast('🔫 Лазарев мёртв. На дороге — его вещи · 🫀 −20', 3200);
    enterScene(4);
  }
  function lazarusLeave() {
    state.campaign.lazarus = 'left'; addStability(-10);
    state.props = state.props.filter(p => p.kind !== 'lazarus');
    toast('🚶 Ты оставил его. Место аварии помечено · 🫀 −10', 3200);
    enterScene(4);
  }
  function enterScene(n) {
    const pr = state.campaign.prologue;
    pr.scene = n; pr.sceneT = 0; pr.pendingScene = null;
    if (n === 1) { state.time = DAY_LEN + 40; state.props = []; }   // авария: кабина-пропсы исчезают
    if (n === 2) {
      state.time = 8;                                     // утро
      player.hp = 45; player.food = 100;
      pr.bleed = true; pr.boom = false;
      spawnScene2Props();
      toast('🌅 Ты выжил. Дверь заклинила — выбирайся', 3000);
    }
    if (n === 3) {
      const lz = state.props.find(p => p.kind === 'lazarus');
      if (lz) state.props.push({ id: 'lazCase', kind: 'lazCase', x: lz.x + .9 * TILE, y: lz.y + .7 * TILE, used: false });
      toast('🧍 Лазарев жив. Тапни по нему', 3000);
    }
    if (n === 4) showHub();
    save();
  }
  function prologueTick(dt) {
    const pr = state.campaign.prologue;
    pr.sceneT += dt;
    if (pr.fade > 0 && pr.scene >= 2) pr.fade = Math.max(0, pr.fade - dt * 1.2);
    if (pr.scene === 1) {
      if (!pr.boom && pr.sceneT >= 10) { pr.boom = true; state.shake = 22; sfx.hurt(); }
      if (pr.boom) {
        pr.fade = Math.min(1, pr.fade + dt * 1.2);
        if (pr.fade >= 1) enterScene(2);
      }
    }
    if (pr.scene === 2) {
      pr.groanT += dt;
      if (pr.groanT > 5) { pr.groanT = 0; toast('🩸 Лазарев: «…помогите…»', 2200); }
      const lz = state.props.find(p => p.kind === 'lazarus');
      if (!pr.bleed && lz && dist(player.x, player.y, lz.x, lz.y) < 64) enterScene(3);
    }
  }
  function spawnScene2Props() {
    const c = carPos();
    state.props.push({ id: 'door', kind: 'door', x: c.x, y: c.y + 1.1 * TILE, used: false });
    state.props.push({ id: 'glove', kind: 'glove', x: c.x + 1.4 * TILE, y: c.y + .6 * TILE, used: false });
    state.props.push({ id: 'lazarus', kind: 'lazarus', x: c.x + 8 * TILE, y: c.y + .5 * TILE, used: false });
  }
  function drawPrologueWorld(ctx) {
    const pr = state.campaign && state.campaign.prologue;
    if (!pr || pr.scene !== 1) return;
    // фигура из леса к машине за 10 с
    const c = carPos();
    const k = Math.min(1, pr.sceneT / 10);
    const fx = c.x + (6.5 - 6 * k) * TILE, fy = c.y - 1.2 * TILE;
    ctx.globalAlpha = .9;
    ART.ell(ctx, fx, fy, 7, 16, '#141a16');           // корпус
    ART.ell(ctx, fx, fy - 12, 5, 5, '#141a16');       // голова
    ctx.globalAlpha = 1;
  }
  function drawPrologueFx(ctx) {
    const pr = state.campaign && state.campaign.prologue;
    if (!pr) return;
    if (pr.scene === 1 && pr.sceneT > 3 && !pr.boom) {  // полоса торможения — не срабатывает
      const w = Math.min(.82, (pr.sceneT - 3) / 4 * .82) * (W * .5);
      const x0 = W * .25, y0 = H * .78;
      ctx.fillStyle = 'rgba(10,14,12,.8)'; ctx.fillRect(x0, y0, W * .5, 14);
      ctx.fillStyle = '#c14a46'; ctx.fillRect(x0, y0, w, 14);
      ctx.fillStyle = '#e6eee6'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('ТОРМОЗ', x0 + 6, y0 + 10);
    }
    if (pr.fade > 0) {                                 // чёрный fade удара/пробуждения
      ctx.fillStyle = 'rgba(0,0,0,' + pr.fade.toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }
  const nightAmount = () => {
    if (state.time < DAY_LEN - 18) return 0;
    if (state.time < DAY_LEN + 14) return (state.time - (DAY_LEN - 18)) / 32;
    if (state.time < CYCLE - 14) return 1;
    return Math.max(0, 1 - (state.time - (CYCLE - 14)) / 28);
  };

  /* ==================== ФАРМ ==================== */
  function hitPile(p) {
    if (!p || p.dead) return;
    const def = PILES[p.t];
    p.hp -= 1;
    let got = 0;
    for (const k in def.yield) { state.inv[k] = (state.inv[k] || 0) + def.yield[k] + gatherBonus(); got += def.yield[k] + gatherBonus(); }
    questAdd('gather', got);
    sfx.pick();
    if (p.hp <= 0) {
      p.dead = state.t + def.res; p.hp = 0;
      // редкий лут с истощённой точки — отдельная посоленная цепочка, +1 lootN (контракт как у убийств)
      const pr = lootRng(state.lootN); state.lootN++;
      if (pr() < (p.t === 'crate' ? 0.06 : 0.02)) {
        const ldef = genLoot(state.lootN - 1, LOOT_PILE_SALT);
        const wx = (p.x + 0.5) * TILE, wy = (p.y + 0.5) * TILE;
        state.loot.push({ id: ldef.id, x: wx, y: wy, def: ldef });
        addFloat(wx, wy, '✦ ' + ldef.name, ldef.col);
      }
    }
  }
  /* Истощённые точки вырастают заново — ресурсы бесконечны.
     Точка восстанавливается всегда, даже если на её клетке что-то построили:
     лучше потерять «прятающийся» ресурс, чем сделать его недоступным навсегда. */
  function regrowPiles() {
    for (const p of state.piles) {
      if (!p.dead || state.t < p.dead) continue;
      p.dead = 0;
      p.hp = PILES[p.t].hp;
    }
  }
  function nearestPile(x, y, maxD) {    let best = null, bd = maxD * maxD;
    for (const p of state.piles) {
      if (p.dead) continue;
      const dx = (p.x + 0.5) * TILE - x, dy = (p.y + 0.5) * TILE - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = p; }
    }
    return best;
  }
  /* ==================== ЕДА ==================== */
  function flashRes(key) {
    const el = $('res-' + key);
    if (!el) return;
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  }
  function eatFood() {
    if ((state.inv.food || 0) <= 0) { toast('Нет еды — построй ферму или собери ягоды'); return false; }
    if (player.food > 92) { toast('Ты пока сыт'); return false; }
    state.inv.food--;
    player.food = Math.min(100, player.food + 30);
    if (player.food > 60 && player.hp < player.maxHp) player.hp = Math.min(player.maxHp, player.hp + 6);
    addFloat(player.x, player.y - 26, '+🍖', '#c8e06a');
    sfx.pick();
    updateHUD();
    return true;
  }

  function harvest() {
    const p = nearestPile(player.x, player.y, 120);
    if (!p) { toast('Рядом нет ресурсов'); return false; }
    hitPile(p);
    return true;
  }

  /* ==================== БОЙ ==================== */
  function nearestZombie(x, y, maxD) {
    let best = null, bd = maxD * maxD;
    for (const z of state.zombies) {
      const dx = z.x - x, dy = z.y - y, d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = z; }
    }
    return best;
  }
  function shoot(x, y, tx, ty, dmg, owner, col, pierce) {
    const a = Math.atan2(ty - y, tx - x);
    state.bullets.push({ x, y, vx: Math.cos(a) * BULLET_SPEED, vy: Math.sin(a) * BULLET_SPEED,
      dmg, life: 1.4, owner, r: owner === 'p' ? 4 : 5, col: col || (owner === 'p' ? '#ffe08a' : '#c86adf'),
      pierce: !!pierce });
    if (owner === 'p') {   // V: гильза + вспышка дула
      addCasing(x, y, a);
      addFlash(x + Math.cos(a) * 12, y + Math.sin(a) * 12, a, '#ffd98a');
    }
  }
  function addCasing(x, y, a) {   // V: гильза — перпендикулярно стволу, 2 отскока → декаль
    const side = a + Math.PI / 2;
    const s = rnd(50, 90) * (rnd(0, 1) < 0.5 ? -1 : 1);
    state.casings.push({ x, y, vx: Math.cos(side) * s, vy: Math.sin(side) * s, life: 0.5, max: 0.5, b: 0 });
  }
  function damageZombie(z, dmg, knock, pierce, dir) {
    const red = pierce ? 0 : (Z_TYPES[z.type] && Z_TYPES[z.type].armor ? Z_TYPES[z.type].armor : 0);
    z.hp -= dmg * (1 - red);
    z.flash = 0.12;
    z.squashT = 0.08;                                    // V: сплющивание
    z.hitDir = dir !== undefined ? dir : z.face;         // V: направление удара (кровь/падение)
    if (knock) { z.x += knock * Math.cos(z.face); z.y += knock * Math.sin(z.face); }
    addBlood(z.x, z.y, dmg > 30 ? 6 : 3, z.hitDir);      // V: кровь вместо зелёных частиц
    if (z.hp <= 0) killZombie(z);
  }
  function killZombie(z) {
    const i = state.zombies.indexOf(z);
    if (i >= 0) state.zombies.splice(i, 1);
    state.kills++;
    questAdd('kills', 1);
    if (z.type === 'brute' || z.type === 'tank') {   // V: тяжёлый килл — стоп-кадр + зум
      state.hitStop = HIT_STOP_T;
      state.hitZoom = 0.2;
    }
    addCorpse(z.x, z.y, z.hitDir !== undefined ? z.hitDir : z.face, z.type,
      Math.cos(z.hitDir !== undefined ? z.hitDir : z.face) * 55,
      Math.sin(z.hitDir !== undefined ? z.hitDir : z.face) * 55);   // V: труп с подскоком от удара
    addXp(z.raider ? 8 : 4);
    addBlood(z.x, z.y, 7, z.hitDir !== undefined ? z.hitDir : z.face);   // V: кровь + лужа вместо зелёных частиц
    addFloat(z.x, z.y, '+1', '#9fd47a');
    sfx.die();
    // детерминированный дроп: 3 независимых значения из одного ролла (1 потребление lootN на убийство);
    // маргинальные частоты как в legacy: scrap 28%, ammo 45% (x2 — нижняя полоса 13.5%), лут по типу — независимы
    const lroll = lootRng(state.lootN); state.lootN++;
    if (lroll() < 0.28) state.inv.scrap = (state.inv.scrap || 0) + 1;
    const av = lroll();
    if (av < 0.45) state.inv.ammo = (state.inv.ammo || 0) + (av < 0.135 ? 2 : 1);
    if (lroll() >= 1 - (LOOT_CHANCE[z.type] || 0.02)) {
      // поток предмета посолен (LOOT_KILL_SALT): база лута не связана с гейтом шанса, все базы достижимы;
      // счётчик по-прежнему 1 потребление lootN на убийство
      const def = genLoot(state.lootN - 1, LOOT_KILL_SALT);
      state.loot.push({ id: def.id, x: z.x, y: z.y, def });
      addFloat(z.x, z.y, '✦ ' + def.name, def.col);
    }
    // R3: монеты — 4-е независимое значение ТОГО ЖЕ ролла. Гейт золота стоит после гейта лута,
    // поэтому маргиналы scrap/ammo/предмет не сдвигаются; бюджет lootN — по-прежнему 1 на убийство.
    const gv = lroll();
    if (gv < (GOLD_CHANCE[z.type] || 0.06)) {
      const cnt = 1 + Math.floor(lroll() * (GOLD_MAX[z.type] || 3));
      state.gold += cnt;
      addFloat(z.x, z.y, '+' + cnt + ' 🪙', '#f0c05a');
    }
  }
  function melee() {
    player.swing = 0.22;
    let hit = false;
    const pierce = state.equip.weapon && state.equip.weapon.leg;   // легендарное оружие пробивает броню
    for (const z of state.zombies.slice()) {
      if (dist(player.x, player.y, z.x, z.y) < MELEE_RANGE + z.r) {
        damageZombie(z, meleeDmg() * dmgMul(), 9, pierce);
        hit = true;
      }
    }
    if (hit) { sfx.hit(); state.shake = Math.max(state.shake, 3); player.impactT = 0.08; }   // V: импакт замаха
    else addParts(player.x + Math.cos(player.face) * 40, player.y + Math.sin(player.face) * 40, 2, '#cbd6cf');
  }
  function attack() {
    if (player.atkCd > 0 || state.over) return;
    const skRate = 1 - (state.skills.combat >= 2 ? 0.06 : 0);   // R2: узел 2 боевой — скорость атаки
    const z = nearestZombie(player.x, player.y, 430 * (state.skills.combat >= 3 ? 1.12 : 1));   // R2: узел 3 боевой — дальность
    if (z && dist(player.x, player.y, z.x, z.y) > MELEE_RANGE * 0.85 && state.inv.ammo > 0) {
      const wq = state.equip.weapon;
      player.atkCd = ((wq && (wq.slot === 'pistol' || wq.slot === 'rifle')) ? SHOT_CD / (wq.stats.rate || 1) : SHOT_CD) * skRate;
      state.inv.ammo--;
      player.face = Math.atan2(z.y - player.y, z.x - player.x);
      shoot(player.x, player.y, z.x, z.y, shotDmg() * dmgMul(), 'p', undefined, wq && wq.leg);
      sfx.shot();
    } else if (z) {
      const wm = state.equip.weapon;
      player.atkCd = ((wm && wm.slot === 'melee') ? MELEE_CD / (wm.stats.rate || 1) : MELEE_CD) * skRate;
      player.face = Math.atan2(z.y - player.y, z.x - player.x);
      melee();
    } else {
      const wm2 = state.equip.weapon;
      player.atkCd = ((wm2 && wm2.slot === 'melee') ? MELEE_CD / (wm2.stats.rate || 1) : MELEE_CD) * skRate;
      melee();
    }
  }
  function hurtPlayer(dmg) {
    if (player.invuln > 0) return;
    const red = armorReduce();
    player.hp -= dmg * (1 - red);
    player.invuln = 0.45; player.hurtT = 0.35;
    state.shake = 7; sfx.hurt();
    if (navigator.vibrate) navigator.vibrate(30);
    if (player.hp <= 0) {
      if (prologueActive()) { player.hp = 1; }        // этап2: смерть в прологе невозможна
      else { player.hp = 0; gameOver(); }
    }
  }

  /* ==================== ЗОМБИ ==================== */
  function spawnZombie(forceType) {
    if (state.zombies.length >= MAX_Z) return;
    let type = forceType;
    if (!type) {
      const day = state.day;
      const pool = ['walker', 'walker'];
      if (day >= 2) pool.push('runner');
      if (day >= 4) pool.push('brute');
      if (day >= 6) pool.push('spitter');
      if (day >= 5) pool.push('tank');
      if (regionAt(Math.floor(player.x / TILE), Math.floor(player.y / TILE)) === 'swamp') pool.push('tank');
      type = pick(pool);
    }
    const def = Z_TYPES[type];
    const ang = rnd(0, Math.PI * 2);
    const rad = rnd(520, 720);
    let x = player.x + Math.cos(ang) * rad, y = player.y + Math.sin(ang) * rad;
    x = clamp(x, TILE, WORLD_PX - TILE); y = clamp(y, TILE, WORLD_PX - TILE);
    let tries = 0;
    while (tries++ < 12 && isSolidCell(Math.floor(x / TILE), Math.floor(y / TILE))) {
      const a2 = rnd(0, Math.PI * 2), r2 = rnd(430, 780);
      x = clamp(player.x + Math.cos(a2) * r2, TILE, WORLD_PX - TILE);
      y = clamp(player.y + Math.sin(a2) * r2, TILE, WORLD_PX - TILE);
    }
    const dayMul = 1 + (state.day - 1) * 0.11;
    const spdMul = Math.min(1.55, 1 + (state.day - 1) * 0.028) * (isNight() ? 1.1 : 1);
    const z = {
      x, y, r: def.r, type, hp: def.hp * dayMul, maxHp: def.hp * dayMul,
      spd: def.spd * spdMul, dmg: def.dmg, atkCd: rnd(0, 1), flash: 0, face: 0,
      squashT: 0, hitDir: 0, lungeT: 0,   // V: реакция на попадание, выпад
      blockedT: 0, bob: rnd(0, 6), wander: rnd(0, 6.28), raider: def.raider ? 1 : 0
    };
    state.zombies.push(z);
    return z;   // отладочным хукам и спавнеру удобнее знать, кого создали
  }
  function nearestStruct(x, y, maxD) {
    let best = null, bd = maxD * maxD;
    for (const s of state.structs) {
      const dx = (s.x + 0.5) * TILE - x, dy = (s.y + 0.5) * TILE - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = s; }
    }
    return best;
  }
  function updateZombies(dt) {
    const night = isNight();
    for (let i = state.zombies.length - 1; i >= 0; i--) {
      const z = state.zombies[i];
      z.atkCd -= dt; z.flash -= dt; z.bob += dt * 6;
      if (z.squashT > 0) z.squashT -= dt;   // V: сплющивание затухает
      if (z.lungeT > 0) z.lungeT -= dt;
      const dx = player.x - z.x, dy = player.y - z.y;
      const d = Math.hypot(dx, dy) || 1;
      z.face = Math.atan2(dy, dx);

      // рейдеры идут на базу, а не на игрока
      if (z.raider) {
        const tgt = nearestStruct(z.x, z.y, 1600);
        if (tgt) {
          const sx = (tgt.x + 0.5) * TILE, sy = (tgt.y + 0.5) * TILE;
          const ddx = sx - z.x, ddy = sy - z.y;
          const dd = Math.hypot(ddx, ddy) || 1;
          z.face = Math.atan2(ddy, ddx);
          if (dd < TILE * 1.5) {
            if (z.atkCd <= 0) {
              z.atkCd = Z_TYPES.raider.cd;
              tgt.hp -= z.dmg * 1.8;
              addChips(sx, sy, materialOf(tgt.type));   // V: щепки по материалу
              addParts(sx, sy, 4, '#c08a4e');
              if (tgt.hp <= 0) { removeStruct(tgt); addParts(sx, sy, 14, '#9c8259'); }
            }
          } else {
            z.x += (ddx / dd) * z.spd * dt;
            z.y += (ddy / dd) * z.spd * dt;
            collide(z);
          }
          continue;
        }
      }

      // дальний зомби — бродит
      if (d > 420) {
        z.wander += dt * 0.6;
        const tx = z.x + Math.cos(z.wander) * 40, ty = z.y + Math.sin(z.wander) * 40;
        z.x += (tx - z.x) * 0.4 * dt; z.y += (ty - z.y) * 0.4 * dt;
        collide(z);
        continue;
      }

      // атака игрока
      if (d < z.r + player.r + 4) {
        if (z.atkCd <= 0) { z.atkCd = Z_TYPES[z.type].cd; z.lungeT = 0.15; hurtPlayer(z.dmg * (night ? 1.15 : 1)); }   // V: выпад
        continue;
      }

      // снайпер-стрелок
      if (z.type === 'spitter' && d < 320) {
        if (z.atkCd <= 0) {
          z.atkCd = Z_TYPES.spitter.cd;
          shoot(z.x, z.y, player.x, player.y, z.dmg, 'z');
        }
      }

      // движение с обходом препятствий
      const spd = z.spd * (night ? 1.08 : 1) * spotSlowFactor(z);   // V: прожектор замедляет
      let nx = z.x + (dx / d) * spd * dt, ny = z.y + (dy / d) * spd * dt;
      const before = { x: z.x, y: z.y };
      z.x = nx; z.y = ny;
      collide(z);
      const moved = Math.hypot(z.x - before.x, z.y - before.y);
      if (moved < spd * dt * 0.35) {
        z.blockedT += dt;
        // пробуем обойти
        const base = Math.atan2(dy, dx);
        const offs = [0.7, -0.7, 1.4, -1.4];
        let moved2 = false;
        for (const o of offs) {
          const a = base + o;
          const tx = z.x + Math.cos(a) * spd * dt * 2, ty = z.y + Math.sin(a) * spd * dt * 2;
          const ox = z.x, oy = z.y;
          z.x = tx; z.y = ty; collide(z);
          if (Math.hypot(z.x - ox, z.y - oy) > 0.4) { moved2 = true; break; }
          z.x = ox; z.y = oy;
        }
        if (!moved2) {
          // упёрлись — ломаем преграду
          if (z.blockedT > 0.45) {
            const s = z.blockedBy;
            if (s) {
              z.atkCd -= dt;
              if (z.atkCd <= 0) {
                z.atkCd = Z_TYPES[z.type].cd;
                s.hp -= z.dmg * 1.6;
                addParts((s.x + 0.5) * TILE, (s.y + 0.5) * TILE, 3, '#c08a4e');
                if (s.hp <= 0) {
                  addParts((s.x + 0.5) * TILE, (s.y + 0.5) * TILE, 14, '#9c8259');
                  removeStruct(s);
                }
              }
            }
          }
        } else z.blockedT = 0;
      } else z.blockedT = 0;
    }
  }

  /* ==================== ПУЛИ / ЧАСТИЦЫ ==================== */
  function updateBullets(dt) {
    for (let i = state.bullets.length - 1; i >= 0; i--) {
      const b = state.bullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      let dead = b.life <= 0;
      if (!dead && b.owner === 'p') {
        for (const z of state.zombies) {
          if (dist(b.x, b.y, z.x, z.y) < z.r + b.r) {
            damageZombie(z, b.dmg, 3, b.pierce); dead = true; break;
          }
        }
      } else if (!dead && b.owner === 'z') {
        if (dist(b.x, b.y, player.x, player.y) < player.r + b.r) { hurtPlayer(b.dmg); dead = true; }
      }
      if (!dead && (b.x < 0 || b.y < 0 || b.x > WORLD_PX || b.y > WORLD_PX)) dead = true;
      if (dead) state.bullets.splice(i, 1);
    }
  }
  function addParts(x, y, n, col) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), s = rnd(30, 120);
      state.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.25, 0.6), max: 0.6, size: rnd(2, 4.5), col });
    }
    if (state.parts.length > 180) state.parts.splice(0, state.parts.length - 180);   // V: бюджет 180
  }
  function addFloat(x, y, txt, col) {
    state.floats.push({ x, y, txt, col, life: 0.9 });
  }

  /* V: транзиент-визуал боя — живёт только в памяти, в сейв не попадает */
  function addDecal(x, y, r, col) {
    state.decals.push({ x, y, r, col, a: 0.55 });
    if (state.decals.length > 120) state.decals.shift();   // FIFO: старые растворяются первыми
  }
  function addFlash(x, y, ang, col) {
    state.flashes.push({ x, y, ang, col, life: 0.08, max: 0.08 });
    if (state.flashes.length > 8) state.flashes.shift();
  }
  function addCorpse(x, y, face, type, kx, ky) {
    state.corpses.push({ x, y, face, type, t: 0, vx: kx || 0, vy: ky || 0 });
  }
  /* V: кровь — конус по направлению удара + лужа-декаль при сильном событии */
  function addBlood(x, y, n, dir) {
    const d = dir || 0;
    for (let i = 0; i < n; i++) {
      const a = d + rnd(-0.6, 0.6), s = rnd(40, 140);
      state.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: rnd(0.25, 0.5), max: 0.5, size: rnd(1.5, 3), col: i & 1 ? '#7a1f16' : '#94261b' });
    }
    if (n >= 4) addDecal(x + Math.cos(d) * 6, y + Math.sin(d) * 6, rnd(6, 11), 'rgba(96,18,12,0.5)');
    if (state.parts.length > 180) state.parts.splice(0, state.parts.length - 180);
  }
  /* V: щепки по материалу постройки */
  const CHIP_COL = { wood: '#a87b45', concrete: '#9aa0a3', metal: '#ffd76a' };
  function materialOf(type) {
    return type === 'wall_wood' || type === 'door' ? 'wood' : type === 'wall_concrete' ? 'concrete' : 'metal';
  }
  function addChips(x, y, mat) {
    const col = CHIP_COL[mat] || '#9aa0a3';
    for (let i = 0; i < 5; i++) {
      const a = rnd(0, 6.2832), s = rnd(30, 90);
      state.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: rnd(0.2, 0.45), max: 0.45, size: mat === 'wood' ? 3 : 2, col });
    }
    if (state.parts.length > 180) state.parts.splice(0, state.parts.length - 180);
  }
  function updateParts(dt) {
    for (let i = state.parts.length - 1; i >= 0; i--) {
      const p = state.parts[i];
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92;
      if (p.life <= 0) state.parts.splice(i, 1);
    }
    for (let i = state.floats.length - 1; i >= 0; i--) {
      const f = state.floats[i];
      f.life -= dt; f.y -= 26 * dt;
      if (f.life <= 0) state.floats.splice(i, 1);
    }
    /* V: вспышки, гильзы, трупы */
    for (let i = state.flashes.length - 1; i >= 0; i--) {
      state.flashes[i].life -= dt;
      if (state.flashes[i].life <= 0) state.flashes.splice(i, 1);
    }
    for (let i = state.casings.length - 1; i >= 0; i--) {
      const c = state.casings[i];
      c.life -= dt; c.x += c.vx * dt; c.y += c.vy * dt; c.vx *= 0.97; c.vy *= 0.97;
      // «отскоки» гильзы: при затухании скорости направление меняется дважды, потом декаль
      if (c.b < 2 && c.life <= c.max * (1 - 0.3 * (c.b + 1))) { c.b++; c.vx *= -0.45; c.vy *= -0.45; }
      if (c.life <= 0) { addDecal(c.x, c.y, 1.6, '#c9a84a'); state.casings.splice(i, 1); }
    }
    for (let i = state.corpses.length - 1; i >= 0; i--) {
      const c = state.corpses[i];
      c.t += dt; c.x += c.vx * dt; c.y += c.vy * dt; c.vx *= 0.85; c.vy *= 0.85;
      if (c.t > 0.75) state.corpses.splice(i, 1);   // 0.3с падение + 0.45с fade
    }
  }

  /* ==================== ЖИВОЙ МИР: листья, пыль ==================== */
  let leafT = 0, dustT = 0;
  function updateAmbient(dt) {
    /* ветер срывает листья с деревьев в кадре */
    leafT -= dt;
    if (leafT <= 0) {
      leafT = 0.22;
      const x0 = cam.x - 60, x1 = cam.x + W + 60, y0 = cam.y - 60, y1 = cam.y + H + 60;
      let tree = null, seen = 0;
      for (const p of state.piles) {
        if (p.dead || p.t !== 'tree') continue;
        const px = (p.x + 0.5) * TILE, py = (p.y + 0.5) * TILE;
        if (px < x0 || px > x1 || py < y0 || py > y1) continue;
        seen++;
        if (Math.random() < 1 / seen) tree = p;
      }
      if (tree && state.leaves.length < 80) {
        state.leaves.push({
          x: (tree.x + 0.5) * TILE + rnd(-13, 13),
          y: (tree.y + 0.5) * TILE - 26 + rnd(-8, 8),
          vx: 5 + Math.random() * 9, vy: 3 + Math.random() * 5,
          rot: Math.random() * 6.28, vr: rnd(-2.4, 2.4),
          life: rnd(3.2, 5.5), max: 5.5,
          sw: Math.random() * 6.28,
          col: pick(['#6fa84a', '#8fbc5a', '#c9a84a', '#5f9440'])
        });
      }
    }
    const wind = ART.windAt(player.x, player.y, state.t);
    for (let i = state.leaves.length - 1; i >= 0; i--) {
      const l = state.leaves[i];
      l.life -= dt; l.sw += dt * 2.1;
      l.x += (l.vx + wind * 14 + Math.sin(l.sw) * 11) * dt;
      l.y += l.vy * dt;
      l.vy = Math.min(l.vy + 9 * dt, 30);
      l.rot += l.vr * dt;
      if (l.life <= 0) state.leaves.splice(i, 1);
    }
    /* пыль из-под ног */
    dustT -= dt;
    if (player.moving && !state.riding && dustT <= 0) {
      dustT = 0.17;
      if (state.dust.length > 36) state.dust.shift();
      state.dust.push({ x: player.x + rnd(-4, 4), y: player.y + 4, r: 2.5,
        rmax: 8 + Math.random() * 6, life: 0.55, max: 0.55 });
    }
    for (let i = state.dust.length - 1; i >= 0; i--) {
      const d = state.dust[i];
      d.life -= dt;
      d.r += (d.rmax - d.r) * dt * 5;
      if (d.life <= 0) state.dust.splice(i, 1);
    }
  }
  function drawDustLayer() {
    for (const d of state.dust) ART.drawDust(ctx, d.x, d.y, d.r, 0.5 * (d.life / d.max));
  }
  function drawLeafLayer() {
    for (const l of state.leaves) ART.drawLeaf(ctx, l.x, l.y, l.rot, l.col, Math.min(1, l.life / 1.2));
  }

  /* ==================== ТУРЕЛИ / ФЕРМЫ ==================== */
  function updateStructures(dt) {
    for (const s of state.structs) {
      s.cool -= dt;
      if (s.type === 'turret') {
        if (!s.powered) continue;
        const z = nearestZombie((s.x + 0.5) * TILE, (s.y + 0.5) * TILE, TURRET_RANGE);
        if (z && s.cool <= 0) {
          s.cool = TURRET_CD;
          const sx = (s.x + 0.5) * TILE, sy = (s.y + 0.5) * TILE;
          const a = Math.atan2(z.y - sy, z.x - sx);
          s.aim = a;
          state.bullets.push({ x: sx, y: sy, vx: Math.cos(a) * 620, vy: Math.sin(a) * 620,
            dmg: TURRET_DMG * dmgMul(), life: 1.2, owner: 'p', r: 3.5, col: '#9fe8ff' });
          addCasing(sx, sy, a);   // V: гильза + синяя вспышка турели
          addFlash(sx + Math.cos(a) * 12, sy + Math.sin(a) * 12, a, '#9fe8ff');
        }
      } else if (s.type === 'trap') {
        for (const z of state.zombies) {
          const tx = (s.x + 0.5) * TILE, ty = (s.y + 0.5) * TILE;
          if (dist(z.x, z.y, tx, ty) < TILE * 0.62) {
            z.hp -= 34 * dt;
            if (Math.random() < dt * 6) addParts(z.x, z.y, 1, '#ff9a4a');
            if (z.hp <= 0) killZombie(z);
          }
        }
      } else if (s.type === 'farm') {
        s.foodT = (s.foodT || 0) + dt;
        while (s.foodT >= 5) {
          s.foodT -= 5;
          state.inv.food = (state.inv.food || 0) + 1;
          addFloat((s.x + 0.5) * TILE, (s.y + 0.5) * TILE - 12, '+1 🥫', '#c8e06a');
          flashRes('food');
        }
      } else if (s.type === 'recycler') {
        // переработка хлама в электронику — главный возобновляемый источник 🔋
        s.recT = (s.recT || 0) + dt * (state.skills.tech >= 3 ? 1.15 : 1) * intMul();   // R2 узел 3 + этап1 INT
        while (s.recT >= RECYCLE.time) {
          s.recT -= RECYCLE.time;
          if ((state.inv.scrap || 0) >= RECYCLE.scrap) {
            state.inv.scrap -= RECYCLE.scrap;
            state.inv.elec = (state.inv.elec || 0) + RECYCLE.elec;
            addFloat((s.x + 0.5) * TILE, (s.y + 0.5) * TILE - 14, '+1 🔋', '#7ee0d0');
            flashRes('elec');
            sfx.build();
          }
        }
      }
    }
  }

  /* ==================== ВОЛНЫ ==================== */
  function updateWaves(dt) {
    if (prologueActive()) { prologueTick(dt); return; }   // этап2: в прологе время/волны/спавн ведёт сценарий
    const prev = state.time;
    state.time += dt;
    // закат — начинается ночная волна
    if (prev < DAY_LEN && state.time >= DAY_LEN) {
      state.wave++;
      const burst = Math.min(20, 5 + state.day * 2);
      for (let i = 0; i < burst; i++) spawnZombie();
      toast('🌙 Ночь ' + state.day + ' — волна ' + state.wave + '!', 2600);
      sfx.hurt();
    }
    // рассвет — новый день и новые задания
    if (state.time >= CYCLE) {
      state.time -= CYCLE;
      state.day++;
      state.questDone = {};
      state.questP = { gather: 0, kills: 0, build: 0, night: 0 };
      questAdd('night', 1);
      renderQuests();
      toast('☀ День ' + state.day + '. Задания обновлены!', 2400);
      // радио: обрывистые передачи; с рацией — подробные
      const rd = (STORY.radio || []).find(r => r.day === state.day);
      if (rd) { toast(state.radio ? rd.radio : rd.base, 5600); sfx.pick(); }
      // новая глава — новые записки на карте
      const notesBefore = state.notes.length;
      syncNotes();
      const fresh = state.notes.length - notesBefore;
      if (fresh > 0) {
        toast('📜 В мире появилась новая записка' + (fresh > 1 ? ' — ' + fresh + ' штуки' : ''), 3200);
        flashNoteChip();
      }
    }
    state.spawnT -= dt;
    if (state.spawnT <= 0) {
      const night = isNight();
      const base = night ? 2.2 : 5.0;
      const eagleBonus = (state.pet && state.pet.type === 'eagle') ? 0.7 : 1;
      state.spawnT = Math.max(0.7, base * (1 + (state.day - 1) * 0.08) * eagleBonus);
      if (state.zombies.length < MAX_Z) spawnZombie();
    }
    // ночные набеги рейдеров на базу
    const raidDelay = Math.max(8, Math.min(22, NIGHT_LEN * 0.35));
    if (isNight()) {
      state.raidT -= dt;
      if (state.raidT <= 0) {
        state.raidT = raidDelay + Math.max(0, 14 - state.day);
        const n = Math.min(5, 1 + Math.floor(state.day / 2));
        for (let i = 0; i < n; i++) spawnZombie('raider');
        toast('⚠ Рейдеры идут на базу!', 2600);
        sfx.hurt();
      }
    } else state.raidT = raidDelay;
  }

  /* ==================== ПИТОМЕЦ ==================== */
  function updatePet(dt) {
    const pet = state.pet;
    if (!pet) return;
    const def = PETS[pet.type];
    pet.atkCd -= dt;
    // кормление
    pet.feedT -= dt;
    if (pet.feedT <= 0) {
      pet.feedT = def.feed;
      if ((state.inv.food || 0) > 0) { state.inv.food--; flashRes('food'); }
      else { pet.hungry = true; }
    }
    // следует за игроком
    const dx = player.x - pet.x, dy = player.y - pet.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > 42) {
      const spd = def.speed;
      pet.x += (dx / d) * spd * dt;
      pet.y += (dy / d) * spd * dt;
    }
    // атакует ближайшего зомби
    if (!pet.hungry && pet.atkCd <= 0) {
      const z = nearestZombie(pet.x, pet.y, def.range);
      if (z) {
        pet.atkCd = def.cd;
        damageZombie(z, def.dmg * dmgMul(), 5);
        addFloat(z.x, z.y, '🐾', '#f0d47a');
        sfx.hit();
      }
    }
  }
  function buyPet(type) {
    const def = PETS[type];
    state.pet = { type, x: player.x - 24, y: player.y + 18, hp: 100, feedT: def.feed, atkCd: 0, hungry: false };
    toast(def.i + ' ' + def.n + ' присоединился!');
  }

  /* ==================== ИГРОК ==================== */
  function updatePlayer(dt) {
    player.atkCd -= dt; player.invuln -= dt; player.hurtT -= dt; player.swing -= dt;
    if (player.impactT > 0) player.impactT -= dt;   // V: импакт замаха
    let vx = input.joy.x, vy = input.joy.y;
    if (!vx && !vy) {
      if (keys['a'] || keys['arrowleft']) vx -= 1;
      if (keys['d'] || keys['arrowright']) vx += 1;
      if (keys['w'] || keys['arrowup']) vy -= 1;
      if (keys['s'] || keys['arrowdown']) vy += 1;
    }
    if (vx || vy) {
      state.moveTarget = null;
      const l = Math.hypot(vx, vy) || 1;
      player.face = Math.atan2(vy / l, vx / l);
    } else if (state.moveTarget) {
      const dx = state.moveTarget.x - player.x, dy = state.moveTarget.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d < 10) state.moveTarget = null;
      else { vx = dx / d; vy = dy / d; player.face = Math.atan2(dy, dx); }
    }
    const l = Math.hypot(vx, vy);
    if (l > 1) { vx /= l; vy /= l; }
    player.moving = l > 0.05;
    // скутер: быстрее, но жжёт топливо
    let rideMul = 1;
    if (state.riding && state.bike) {
      rideMul = 1.8;
      state.bike.fuelT = (state.bike.fuelT || 0) - dt;
      if (state.bike.fuelT <= 0) {
        state.bike.fuelT = 12;
        if ((state.inv.wood || 0) > 0) { state.inv.wood--; }
        else { state.riding = false; toast('⛽ Нет топлива — скутер встал'); }
      }
    }
    let spd = PLAYER_SPEED * (state.build ? 0.85 : 1) * rideMul * speedMul();
    if (player.dashT > 0) { spd *= 3; player.dashT -= dt; }   // R2: рывок ×3 (поверх множителей)
    player.x += vx * spd * dt; player.y += vy * spd * dt;
    player.x = clamp(player.x, TILE, WORLD_PX - TILE);
    player.y = clamp(player.y, TILE, WORLD_PX - TILE);
    player.step += Math.hypot(vx, vy) * spd * dt * 0.06;
    collide(player);

    // голод (этап2: в прологе не тратится и не лечит — сценарий держит HP сам)
    const prP = state.campaign && state.campaign.prologue;
    if (!prP) {
      player.food -= 0.3 * dt * (state.skills.survival >= 2 ? 0.92 : 1) * (devFast ? 8 : 1);   // R2: узел 2 выживания
      const regenMul = state.cls === 'medic' ? 1.6 : 1;
      if (player.food <= 0) { player.food = 0; player.hp -= 2.2 * dt; }
      else if (player.food > 55 && player.hp < player.maxHp) player.hp = Math.min(player.maxHp, player.hp + 1.3 * regenMul * dt);
      // авто-еда, чтобы не умереть с голоду в AFK
      if (player.food < 28 && (state.inv.food || 0) > 0) {
        state.eatT = (state.eatT || 0) - dt;
        if (state.eatT <= 0) { state.eatT = 1.1; eatFood(); }
      }
    } else if (prP.bleed) player.hp = Math.max(1, player.hp - 0.7 * dt);   // кровотечение тиком до 1 HP
    if (player.hp <= 0) gameOver();

    if (input.attack) attack();

    if (input.harvest) {
      state.harvestT = (state.harvestT || 0) - dt;
      if (state.harvestT <= 0) {
        state.harvestT = 0.3;
        if (!harvest()) input.harvest = false;
      }
    }
  }

  /* ==================== КАМЕРА ==================== */
  function updateCamera(dt) {
    const tx = clamp(player.x - W / 2, 0, Math.max(0, WORLD_PX - W));
    const ty = clamp(player.y - H / 2, 0, Math.max(0, WORLD_PX - H));
    const k = 1 - Math.pow(0.0015, dt);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
    if (state.shake > 0) {
      state.shake = Math.max(0, state.shake - dt * 18);
      cam.x += rnd(-state.shake, state.shake);
      cam.y += rnd(-state.shake, state.shake);
    }
  }

  /* ==================== ПРОГРЕССИЯ ==================== */
  function costOf(type) {
    const it = ITEMS[type];
    let mul = 1;
    if (state.cls === 'builder' && it.cat === 'walls') mul = 0.75;
    if (state.cls === 'medic' && type === 'medkit') mul = 0.7;
    const out = {};
    for (const k in it.cost) out[k] = Math.max(1, Math.round(it.cost[k] * mul));
    return out;
  }
  /* Единая цена постройки: costOf (каталог с класс-скидкой) минус скидка узла 2 теха (−10%).
     Один источник для показа и списания; refund при сносе остаётся на каталоге ITEMS. */
  function buildCost(type) {
    const c = costOf(type);                       // свежий объект — каталог не мутируется
    const it = ITEMS[type];
    // скидка узла 2 теха — только постройкам: use-предметы (аптечка, броня, питомцы) по каталогу
    if (state.skills.tech >= 2 && !(it && it.use)) for (const k in c) c[k] = Math.max(1, Math.round(c[k] * 0.9));
    return c;
  }
  function hpOf(type) {
    const it = ITEMS[type];
    let mul = 1;
    if (state.cls === 'builder' && it.cat === 'walls') mul = 1.25;
    return Math.round(it.hp * mul);
  }
  function hasStation(type) {
    const req = ITEMS[type].req;
    if (!req) return true;
    for (const s of state.structs) if (s.type === req) return true;
    return false;
  }
  /* чего именно не хватает: список вида «🔋 Электроника 6/8» */
  function missingOf(type) {
    const cost = buildCost(type);
    const miss = [];
    for (const k in cost) {
      const have = Math.floor(state.inv[k] || 0);
      if (have < cost[k]) miss.push(RES[k].i + ' ' + RES[k].n + ' ' + have + '/' + cost[k]);
    }
    return miss;
  }
  function costLine(type) {
    const cost = buildCost(type);
    return Object.keys(cost).map(k => RES[k].i + ' ' + cost[k]).join('  ');
  }
  function dmgMul() {
    let m = 1 + (state.level - 1) * 0.05;
    if (state.cls === 'hunter') m *= 1.3;
    if (state.skills.combat >= 1) m *= 1.08;   // R2: узел 1 боевой
    return m;
  }
  /* ===== Эффекты эквипа (R1) ===== */
  function meleeDmg() { const w = state.equip.weapon; return (w && w.slot === 'melee' ? w.stats.dmg : MELEE_DMG) * strMul(); }
  function shotDmg() { const w = state.equip.weapon; return w && (w.slot === 'pistol' || w.slot === 'rifle') ? w.stats.dmg : SHOT_DMG; }
  function armorReduce() {
    let r = 0;
    if (state.armor) r = Math.max(r, state.armor.reduce);           // крафтовая броня (фолбэк)
    if (state.equip.armor) r = Math.max(r, state.equip.armor.stats.reduce || 0);
    if (state.skills.survival >= 3) r += 0.05;   // R2: узел 3 выживания
    return Math.min(0.6, r);
  }
  function xpMul() {
    const t = state.equip.trinket;
    if (!t) return 1;
    if (t.perk === 'lazar') return 1 + TRINKET_PERKS.lazar.v;   // R3: Медальон Лазаря
    if (t.perk === 'xp') return 1 + TRINKET_PERKS.xp.v;
    return 1;
  }
  function speedMul() { return state.equip.trinket && state.equip.trinket.perk === 'speed' ? 1 + TRINKET_PERKS.speed.v : 1; }
  function gatherBonus() { return state.equip.trinket && state.equip.trinket.perk === 'gather' ? TRINKET_PERKS.gather.v : 0; }
  function pickupRadius() { return 62 * (state.equip.trinket && state.equip.trinket.perk === 'pickup' ? 1 + TRINKET_PERKS.pickup.v : 1); }
  function powerMul() { return state.cls === 'engineer' ? 1.5 : 1; }
  function capMul() { return state.cls === 'engineer' ? 1.5 : 1; }
  function xpNeeded() { return 40 + (state.level - 1) * 25; }
  function addXp(n) {
    state.xp += Math.round(n * xpMul());
    let guard = 0;
    while (state.xp >= xpNeeded() && state.level < MAX_LEVEL && guard++ < 50) {
      state.xp -= xpNeeded();
      state.level++;
      player.maxHp += 8;
      state.sp++;   // R2: очко навыка за уровень
      state.tp++;   // этап1: очко характеристики за уровень
      player.hp = Math.min(player.maxHp, player.hp + 20);
      toast('⭐ Уровень ' + state.level + '! +8 ❤ к максимуму', 2400);
      sfx.pick();
    }
  }
  function questAdd(type, n) {
    state.questP[type] = (state.questP[type] || 0) + n;
    checkQuests();
  }
  function checkQuests() {
    for (const q of QUESTS) {
      if (state.questDone[q.id]) continue;
      if ((state.questP[q.type] || 0) >= q.need) {
        state.questDone[q.id] = true;
        for (const k in q.reward) {
          if (k === 'gold') state.gold += q.reward[k];   // R3: монеты — валюта, не ресурс инвентаря
          else state.inv[k] = (state.inv[k] || 0) + q.reward[k];
        }
        addXp(q.xp);
        toast('✅ Задание «' + q.n + '» — награда получена!', 2800);
        sfx.pick();
        renderQuests();
      }
    }
  }

  /* ==================== СЮЖЕТ: ЗАПИСКИ ВЫЖИВШИХ ==================== */
  function noteDef(id) {
    for (const d of STORY.notes) if (d.id === id) return d;
    return null;
  }
  function chapterOf(id) {
    for (const c of STORY.chapters) if (c.id === id) return c;
    return null;
  }
  /* ищем свободную клетку рядом с якорем, чтобы записка не спряталась под забором */
  function noteFreeCell(cx, cy) {
    for (let r = 0; r <= 10; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = cx + dx, y = cy + dy;
          if (x < 2 || y < 2 || x >= WORLD_W - 2 || y >= WORLD_H - 2) continue;
          if (structAt(x, y) || pileAt(x, y)) continue;
          let blocked = false;
          for (const rk of state.rocks) if (rk.x === x && rk.y === y) { blocked = true; break; }
          if (blocked) continue;
          return { x, y };
        }
      }
    }
    return { x: clamp(cx, 2, WORLD_W - 3), y: clamp(cy, 2, WORLD_H - 3) };
  }
  /* На карте лежат ровно те записки, что уже «по сюжету» появились и ещё не найдены.
     Позиция детерминирована: тот же сид — та же карта, та же записка на том же месте. */
  function syncNotes() {
    if (prologueActive()) return;   // этап2/р1.1: записки не лежат на стартовой трассе — появляются в песочнице
    const want = [];
    for (const d of STORY.notes) {
      if (d.day > state.day) continue;
      if (d.after && !state.met) continue;
      if (state.found[d.id]) continue;
      want.push(d);
    }
    state.notes = state.notes.filter(n => want.some(d => d.id === n.id));
    for (const d of want) {
      if (state.notes.some(n => n.id === d.id)) continue;
      const cell = noteFreeCell(d.x, d.y);
      state.notes.push({
        id: d.id, cx: cell.x, cy: cell.y,
        x: (cell.x + 0.5) * TILE, y: (cell.y + 0.5) * TILE
      });
    }
  }
  function noteAtCell(cx, cy) {
    for (const n of state.notes) if (n.cx === cx && n.cy === cy) return n;
    return null;
  }

  /* точка встречи с выжившими: seeded-подбор поля вдали от базы */
  function pickMeetCell() {
    const r = mulberry32((state.seed ^ 0x4D4554) >>> 0);
    for (let i = 0; i < 4000; i++) {
      const cx = 4 + Math.floor(r() * (WORLD_W - 8));
      const cy = 4 + Math.floor(r() * (WORLD_H - 8));
      if (regionAt(cx, cy) !== 'fields') continue;
      if (isSolidCell(cx, cy) || pileAt(cx, cy) || noteAtCell(cx, cy)) continue;
      const dx = cx - CX, dy = cy - CY;
      if (dx * dx + dy * dy < 18 * 18) continue;
      return { cx, cy };
    }
    return { cx: Math.max(2, CX - 26), cy: Math.min(WORLD_H - 3, CY + 26) };
  }
  function nearestNote(wx, wy, maxD) {
    let best = null, bd = maxD * maxD;
    for (const n of state.notes) {
      const dx = n.x - wx, dy = n.y - wy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = n; }
    }
    return best;
  }
  function nearestLoot(wx, wy, maxD) {
    let best = null, bd = maxD * maxD;
    for (const l of state.loot) {
      const dx = l.x - wx, dy = l.y - wy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = l; }
    }
    return best;
  }
  function pickLoot(l) {
    if (state.bag.length >= bagCap()) { toast('Сумка полна (' + bagCap() + ') — надень или выброси'); return; }
    state.loot = state.loot.filter(x => x !== l);
    state.bag.push(l.def);
    toast('✦ Найдено: ' + l.def.name, 2600);
    sfx.pick(); updateHUD();
  }
  /* Надеть предмет из сумки в слот (R1): прежний предмет возвращается в сумку,
     hp-бонус брони увеличивает только maxHp (ёмкость), текущее hp лишь клампится вниз —
     хил при надевании запрещён (анти-эксплойт). */
  function equipItem(def) {
    if (!def || !state.bag.some(x => x.id === def.id)) return;
    /* оружейные слоты лута (melee/pistol/rifle) живут в одном гнезде equip.weapon */
    const eqSlot = (def.slot === 'melee' || def.slot === 'pistol' || def.slot === 'rifle') ? 'weapon' : def.slot;
    const cur = state.equip[eqSlot];
    if (cur && eqSlot === 'armor') {          // F1: старый hp-бонус уходит до добавления нового
      const old = cur.stats.hp || 0;
      player.maxHp = Math.max(100, player.maxHp - old);
      player.hp = Math.min(player.hp, player.maxHp);
    }
    state.equip[eqSlot] = def;
    state.bag = state.bag.filter(x => x.id !== def.id);
    if (cur) state.bag.push(cur);
    if (eqSlot === 'armor') {
      const bonus = def.stats.hp || 0;
      player.maxHp += bonus;
      player.hp = Math.min(player.hp, player.maxHp);   // лечение — только еда/аптечки (анти-эксплойт)
    }
    sfx.build(); updateHUD();
  }
  /* Снять предмет из слота: hp-бонус откатывается симметрично,
     maxHp не опускается ниже базовых 100 (уровни добавляют сверху).
     F2: при полной сумке снятие запрещено — предмет остаётся надетым (как pickLoot). */
  function takeOff(slot) {
    const cur = state.equip[slot];
    if (!cur) return;
    if (state.bag.length >= bagCap()) { toast('Сумка полна (' + bagCap() + ') — не снять'); return; }
    if (slot === 'armor') {
      const bonus = cur.stats.hp || 0;
      player.maxHp = Math.max(100, player.maxHp - bonus);
      player.hp = Math.min(player.hp, player.maxHp);
    }
    state.equip[slot] = null;
    state.bag.push(cur);
    sfx.pick(); updateHUD();
  }
  function foundCount() {
    let n = 0;
    for (const id in state.found) if (state.found[id]) n++;
    return n;
  }
  function storyTotal() {
    return STORY.notes.filter(d => !d.after || state.met).length;
  }
  function isUnlocked(d) { return d.epilogue ? !!state.met : state.day >= d.day; }
  /* открыт ли хоть один «читательный» экран — мир на это время стоит */
  function readingOpen() {
    return !!((dom.letterOverlay && !dom.letterOverlay.classList.contains('hidden')) ||
              (dom.journalOverlay && !dom.journalOverlay.classList.contains('hidden')) ||
              (dom.finaleOverlay && !dom.finaleOverlay.classList.contains('hidden')) ||
              (dom.charOverlay && !dom.charOverlay.classList.contains('hidden')) ||
              (dom.tradeOverlay && !dom.tradeOverlay.classList.contains('hidden')) ||
              (dom.skillOverlay && !dom.skillOverlay.classList.contains('hidden')) ||
              (dom.proOverlay && !dom.proOverlay.classList.contains('hidden')));
  }

  /* эпилог: встреча у костра — мир продолжается как sandbox */
  function showEpilogue() {
    state.met = true;
    if (dom.finaleText) dom.finaleText.textContent =
      'Костёр увидели с дороги. Из темноты вышли двое — подняли руки, не стволы. Внутри палатки были люди. Настоящие.\n\n' +
      '— Ты дошёл, — сказал старший. — Протокол из лаборатории 4 у нас. Врач повторил результат дважды: заражённые первой и второй стадии выходят чистыми. Вакцина работает.\n\n' +
      'Он вколол первую дозу прямо там, у огня. Утром ты впервые за много дней уснул, не пересчитывая патроны.';
    if (dom.finaleDay) dom.finaleDay.textContent = 'День ' + state.day;
    if (dom.finaleStats) dom.finaleStats.innerHTML =
      '<span>☀ Дней: ' + state.day + '</span>' +
      '<span>📜 Записки: ' + foundCount() + '/' + storyTotal() + '</span>' +
      '<span>🔨 Постройки: ' + state.structs.length + '</span>' +
      '<span>☠ Зомби: ' + state.kills + '</span>';
    if (dom.finaleOverlay) dom.finaleOverlay.classList.remove('hidden');
    state.paused = true;   // эпилог читают в тишине: мир ждёт
    toast('🏕 Вы встретили выживших. Мир продолжается.', 3800);
    syncNotes(); renderJournal(); updateHUD();
  }
  function closeFinale() {
    if (dom.finaleOverlay) dom.finaleOverlay.classList.add('hidden');
    state.paused = readingOpen();
  }

  /* показать письмо на бумаге */
  function showLetter(d) {
    if (!dom.letterOverlay) return;
    const ch = chapterOf(d.chapter);
    dom.letterChapter.textContent = ch ? ch.title : '';
    dom.letterDate.textContent = d.date || '';
    dom.letterTitle.textContent = d.title || '';
    dom.letterText.textContent = d.text || '';
    dom.letterAuthor.textContent = '— ' + (d.author || 'неизвестный');
    dom.letterPlace.textContent = d.place || '';
    if (dom.journalOverlay) dom.journalOverlay.classList.add('hidden');
    dom.letterOverlay.classList.remove('hidden');
    state.paused = true;   // письмо читают в тишине: мир ждёт
  }
  function closeLetter() {
    if (dom.letterOverlay) dom.letterOverlay.classList.add('hidden');
    state.paused = readingOpen();
  }
  /* подобрали записку: читаем, получаем XP, записка убирается с карты навсегда */
  function openNote(n) {
    const d = noteDef(n.id);
    if (!d) return;
    state.found[d.id] = true;
    state.notes = state.notes.filter(x => x.id !== d.id);
    addXp(d.xp || 20);
    showLetter(d);
    renderJournal();
    updateHUD();
    sfx.pick();
    toast('✉ Найдена записка: «' + d.title + '»  +' + (d.xp || 20) + ' XP', 2800);
  }
  /* журнал: собранные письма и намёки, где искать ненайденные */
  function renderJournal() {
    if (!dom.journalList) return;
    dom.journalList.innerHTML = '';
    for (const ch of STORY.chapters) {
      const box = document.createElement('div');
      const notes = STORY.notes.filter(d => d.chapter === ch.id);
      const foundN = notes.filter(d => state.found[d.id]).length;
      const open = isUnlocked(ch);
      box.className = 'jn-chapter' + (open ? '' : ' locked');
      const head = document.createElement('div');
      head.className = 'jn-chtitle';
      head.innerHTML = '<b>' + (open ? 'Глава ' + ch.id + '. ' + ch.title : 'Глава ' + ch.id + '. ???') +
        '</b><span>' + foundN + ' / ' + notes.length + '</span>';
      box.appendChild(head);
      if (open) {
        const sub = document.createElement('div');
        sub.className = 'jn-sub';
        sub.textContent = ch.sub || '';
        box.appendChild(sub);
        for (const d of notes) {
          if (state.found[d.id]) {
            const b = document.createElement('button');
            b.className = 'jn-item found';
            b.innerHTML = '<div class="jt">✉ ' + d.title + '</div>' +
              '<div class="jm">' + d.author + ' · ' + d.date + '</div>';
            b.onclick = () => showLetter(d);
            box.appendChild(b);
          } else {
            const m = document.createElement('div');
            m.className = 'jn-miss';
            const reg = REGIONS[d.region] ? REGIONS[d.region].n : 'мире';
            m.innerHTML = '🔒 <b>Не найдена</b> — ищи в: ' + reg;
            box.appendChild(m);
          }
        }
      } else {
        const m = document.createElement('div');
        m.className = 'jn-miss';
        m.textContent = ch.epilogue ? '🔒 Откроется после встречи с выжившими' : '🔒 Глава откроется на ' + ch.day + '-й день';
        box.appendChild(m);
      }
      dom.journalList.appendChild(box);
    }
    if (dom.journalStat) dom.journalStat.textContent = 'Найдено ' + foundCount() + ' из ' + storyTotal();
  }
  function openJournal() {
    renderJournal();
    if (dom.menuOverlay) dom.menuOverlay.classList.add('hidden');
    if (dom.letterOverlay) dom.letterOverlay.classList.add('hidden');
    if (dom.journalOverlay) dom.journalOverlay.classList.remove('hidden');
    state.paused = true;
  }
  function closeJournal() {
    if (dom.journalOverlay) dom.journalOverlay.classList.add('hidden');
    state.paused = readingOpen();
  }

  /* ==================== ПЕРСОНАЖ (R1) ==================== */
  /* короткая строка статов предмета для слота/сумки */
  function statHint(def) {
    if (def.slot === 'melee' || def.slot === 'pistol' || def.slot === 'rifle')
      return '⚔ ' + (def.stats.dmg || 0) + ' · ×' + (def.stats.rate || 1);
    if (def.slot === 'armor')
      return '🛡 −' + Math.round((def.stats.reduce || 0) * 100) + '% · +' + (def.stats.hp || 0) + ' hp';
    if (def.slot === 'trinket') {
      const p = TRINKET_PERKS[def.perk];
      return p ? p.n : '';
    }
    return '';
  }
  /* ==================== ПРОДАЖА ЛУТА (R3) ====================
     Цена по редкости 12/28/65/160; оружие (melee/pistol/rifle) — ×1.5.
     Продажа доступна всегда: торговцы «скупают по радио» (осознанный трейд-офф UX). */
  const SELL_PRICE = [12, 28, 65, 160, 400];   // этап1/4: 5 ступеней
  function sellPrice(def) {
    const base = SELL_PRICE[clamp(def.rarity || 0, 0, 4)];
    const isWeapon = def.slot === 'melee' || def.slot === 'pistol' || def.slot === 'rifle';
    return Math.round(base * (isWeapon ? 1.5 : 1));
  }
  function sellItem(def) {
    const i = state.bag.indexOf(def);
    if (i < 0) return false;
    const price = sellPrice(def);
    state.bag.splice(i, 1);
    state.gold += price;
    toast('💰 Продано: ' + def.name + ' (+' + price + ' 🪙)', 2400);
    sfx.pick();
    renderChar();
    updateHUD();
    return true;
  }
  function renderChar() {
    if (!dom.charStats) return;
    dom.charStats.innerHTML =
      '❤ ' + Math.ceil(player.hp) + '/' + Math.ceil(player.maxHp) + ' · ⭐ ур. ' + state.level +
      '<br>Урон: ближний ' + meleeDmg() + ' · дальний ' + shotDmg() +
      ' · Броня: −' + Math.round(armorReduce() * 100) + '%' +
      ' · Опыт: ×' + xpMul().toFixed(2) + ' · Скорость: ×' + speedMul().toFixed(2);
    /* три гнезда экипировки; броню/талисман можно снять (оружие — только заменой) */
    dom.charSlots.innerHTML = '';
    const slots = [['weapon', 'Оружие'], ['armor', 'Броня'], ['trinket', 'Талисман']];
    for (const [key, label] of slots) {
      const d = document.createElement('div');
      d.className = 'eq-slot';
      const it = state.equip[key];
      d.innerHTML = '<b>' + label + '</b>' + (it
        ? '<span style="color:' + it.col + '">' + it.name + '</span><br><span class="tiny">' + statHint(it) + '</span>'
        : '<span class="tiny">— пусто —</span>');
      if (it && key !== 'weapon') {
        const b = document.createElement('button');
        b.textContent = 'Снять';
        b.onclick = () => { takeOff(key); renderChar(); };
        d.appendChild(b);
      }
      dom.charSlots.appendChild(d);
    }
    /* сумка: клик по предмету — надеть (проверки ёмкости внутри equipItem/takeOff); 💰 — продать (R3) */
    dom.charBag.innerHTML = '';
    for (const def of state.bag) {
      const row = document.createElement('div');
      row.className = 'bag-item';
      const b = document.createElement('button');
      b.className = 'bag-equip';
      b.innerHTML = '<span style="color:' + def.col + '">' + def.name + '</span>' +
        '<br><span class="tiny">' + statHint(def) + '</span>';
      b.onclick = () => { equipItem(def); renderChar(); };
      row.appendChild(b);
      const sell = document.createElement('button');
      sell.className = 'bag-sell';
      sell.innerHTML = '💰 ' + sellPrice(def);
      sell.title = 'Продать за ' + sellPrice(def) + ' монет';
      sell.onclick = () => { sellItem(def); };
      row.appendChild(sell);
      dom.charBag.appendChild(row);
    }
    if (dom.charBagN) dom.charBagN.textContent = state.bag.length;
    if (dom.charBagCap) dom.charBagCap.textContent = bagCap();   // этап1/4: Логист расширяет сумку
  }
  function openChar() {
    renderChar();
    if (dom.journalOverlay) dom.journalOverlay.classList.add('hidden');
    if (dom.letterOverlay) dom.letterOverlay.classList.add('hidden');
    if (dom.charOverlay) dom.charOverlay.classList.remove('hidden');
    state.paused = true;   // инвентарь смотрят в тишине: мир ждёт
  }
  function closeChar() {
    if (dom.charOverlay) dom.charOverlay.classList.add('hidden');
    state.paused = readingOpen();
  }
  function flashNoteChip() {
    if (!dom.noteChip) return;
    dom.noteChip.classList.remove('flash');
    void dom.noteChip.offsetWidth;
    dom.noteChip.classList.add('flash');
  }

  /* ==================== СТРОИТЕЛЬСТВО ==================== */
  function canAfford(cost) {
    for (const k in cost) if ((state.inv[k] || 0) < cost[k]) return false;
    return true;
  }
  function pay(cost) { for (const k in cost) state.inv[k] -= cost[k]; }
  function refund(cost, frac) { for (const k in cost) state.inv[k] = (state.inv[k] || 0) + Math.floor(cost[k] * frac); }

  function cellInRange(cx, cy) {
    const px = (cx + 0.5) * TILE, py = (cy + 0.5) * TILE;
    return dist(px, py, player.x, player.y) <= BUILD_RANGE;
  }
  function canPlace(type, cx, cy) {
    if (cx < 0 || cy < 0 || cx >= WORLD_W || cy >= WORLD_H) return false;
    if (structAt(cx, cy)) return false;
    if (pileAt(cx, cy)) return false;
    if (noteAtCell(cx, cy)) return false;
    if (traderAtCell(cx, cy)) return false;   // R3: на месте торговца строить нельзя
    for (const r of state.rocks) if (r.x === cx && r.y === cy) return false;
    if (!cellInRange(cx, cy)) return false;
    if (!hasStation(type)) return false;
    return canAfford(buildCost(type));
  }
  function tryPlace(type, cx, cy) {
    if (!canPlace(type, cx, cy)) return false;
    const bc = buildCost(type);   // buildCost возвращает свежий объект — каталог ITEMS не мутируется
    pay(bc);
    const s = addStruct(type, cx, cy, 1);
    s.hp = hpOf(type); s.maxHp = s.hp;
    if (type === 'radio_st') {
      state.radio = true;
      state.meet = pickMeetCell();
      toast('📻 Рация ловит сигнал! На карте виден дым — к костру.', 4200);
    }
    questAdd('build', 1);
    sfx.build();
    return true;
  }
  function lineCells(x0, y0, x1, y1) {
    const cells = [];
    let dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx - dy, x = x0, y = y0, guard = 0;
    while (guard++ < 400) {
      cells.push([x, y]);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x += sx; }
      if (e2 < dx) { err += dx; y += sy; }
    }
    return cells;
  }

  /* ==================== ОТРИСОВКА ==================== */
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.floor(W * DPR); canvas.height = Math.floor(H * DPR);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    lightCanvas.width = canvas.width; lightCanvas.height = canvas.height;
    lctx = lightCanvas.getContext('2d');
    layoutMinimap();
  }

  function drawGround() {
    ctx.drawImage(ground, 0, 0);
  }

  /* ==================== ОТРИСОВКА МИРА (объёмная 2.5D) ==================== */
  /* стабильный ГПСЧ: текстура постройки одинакова каждый кадр */
  function seededRnd(seed) {
    let s = (seed * 7919) | 0;
    if (s <= 0) s = 7919;
    return function () {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
  }

  const drawPool = [];
  const drawActive = [];
  function pushDraw(y, kind, ref, px, py) {
    const i = drawActive.length;
    let it = drawPool[i];
    if (!it) it = drawPool[i] = { y: 0, kind: 0, ref: null, px: 0, py: 0 };
    it.y = y; it.kind = kind; it.ref = ref; it.px = px; it.py = py;
    drawActive.push(it);
  }
  function byY(a, b) { return a.y - b.y; }

  /* Собираем объекты, попавшие в кадр, и сортируем по Y:
     игрок корректно перекрывается зомби, постройками и кронами деревьев. */
  function buildDrawList() {
    drawActive.length = 0;
    const m = 110;
    const x0 = cam.x - m, x1 = cam.x + W + m, y0 = cam.y - m, y1 = cam.y + H + m;
    for (const p of state.piles) {
      const px = (p.x + 0.5) * TILE, py = (p.y + 0.5) * TILE;
      if (px < x0 || px > x1 || py < y0 || py > y1) continue;
      pushDraw(py, 0, p, px, py);
    }
    for (const r of state.rocks) {
      const px = (r.x + 0.5) * TILE, py = (r.y + 0.5) * TILE;
      if (px < x0 || px > x1 || py < y0 || py > y1) continue;
      pushDraw(py, 1, r, px, py);
    }
    for (const s of state.structs) {
      const px = s.x * TILE, py = s.y * TILE;
      if (px + TILE < x0 || px > x1 || py + TILE < y0 || py > y1) continue;
      pushDraw(py + TILE * 0.75, 2, s, px, py);
    }
    for (const z of state.zombies) {
      if (z.x < x0 || z.x > x1 || z.y < y0 || z.y > y1) continue;
      pushDraw(z.y, 3, z, z.x, z.y);
    }
    for (const n of state.notes) {
      if (n.x < x0 || n.x > x1 || n.y < y0 || n.y > y1) continue;
      pushDraw(n.y, 6, n, n.x, n.y);
    }
    for (const p of state.props) {
      if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) continue;
      pushDraw(p.y, 7, p, p.x, p.y);
    }
    if (state.pet) {
      const pt = state.pet;
      if (pt.x >= x0 && pt.x <= x1 && pt.y >= y0 && pt.y <= y1) pushDraw(pt.y, 4, pt, pt.x, pt.y);
    }
    pushDraw(player.y, 5, null, player.x, player.y);
    drawActive.sort(byY);
  }

  function drawStruct(s, x, y, night) {
    const opt = {
      time: state.t,
      rnd: seededRnd(s.seed * 97 + s.type.length * 13),
      powered: !!s.powered,
      night: night,
      fuel: state.inv.wood > 0,
      aim: s.aim || 0
    };
    if (s.type === 'battery') {
      const cap = (ITEMS.battery.cap || 150) * capMul();
      opt.energy = cap > 0 ? clamp((s.energy || 0) / cap, 0, 1) : 0;
    }
    ART.drawStruct(ctx, s.type, x, y, TILE, opt);
    if (s.hp < s.maxHp * 0.99) {
      ctx.strokeStyle = 'rgba(255,90,70,' + (0.4 + 0.4 * (1 - s.hp / s.maxHp)) + ')';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 2, y + 2, TILE - 4, TILE - 4);
    }
  }

  function drawZombie(z, x, y) {
    const bob = Math.sin(z.bob) * 1.2;
    ART.drawZombie(ctx, z.type, x, y + bob, {
      time: state.t,
      phase: z.bob,
      face: z.face,
      flash: z.flash > 0,
      squash: z.squashT > 0,   // V: сплющивание
      hitDir: z.hitDir,        // V: микросдвиг от удара
      lunge: Math.max(0, z.lungeT) / 0.15,   // V: выпад
      hp: clamp(z.hp / z.maxHp, 0, 1)
    });
    // орёл подсвечивает врагов
    if (state.pet && state.pet.type === 'eagle' && dist(x, y, player.x, player.y) < 340) {
      ctx.strokeStyle = 'rgba(255,140,70,0.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, z.r + 7, 0, 6.2832); ctx.stroke();
    }
  }

  function drawPet(pt) {
    ART.drawPet(ctx, pt.type, pt.x, pt.y, { time: state.t, hungry: pt.hungry });
    if (pt.hungry) {
      ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('🍖', pt.x, pt.y - 20);
    }
  }

  function drawPlayer() {
    const x = player.x, y = player.y;
    if (player.invuln > 0 && Math.floor(state.t * 20) % 2 === 0) return;
    if (state.riding && state.bike) {
      ART.drawBike(ctx, x, y, { face: player.face, time: state.t });
    }
    const cls = state.cls;
    const jacket = player.hurtT > 0 ? '#ff8a80'
      : cls === 'engineer' ? '#4f8fa8'
      : cls === 'builder' ? '#b07a3c'
      : cls === 'hunter' ? '#8a4f42'
      : cls === 'medic' ? '#d9e2e8'
      : '#4f8fd0';
    const weapon = player.swing > 0 ? 'sword' : (state.inv.ammo > 0 ? 'gun' : 'sword');
    ART.drawHuman(ctx, x, y, {
      phase: player.step * 1.5,
      face: player.face,
      colors: { skin: '#e8d3b4', jacket: jacket, pants: '#33404f', hair: '#3a2a1e' },
      weapon: weapon,
      armor: (state.equip.armor || state.armor) ? (state.equip.armor ? 'iron' : state.armor.type === 'iron_armor' ? 'iron' : 'cloth') : null,
      cap: cls === 'engineer',
      scale: 1
    });
    // замах мечом: шлейф по дуге + импакт-вспышка при попадании
    if (player.swing > 0) {
      const p = 1 - player.swing / 0.22;
      const rr = MELEE_RANGE * (0.5 + p * 0.5);
      const grad = ctx.createRadialGradient(x, y, rr * 0.35, x, y, rr);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, 'rgba(255,255,255,' + (0.32 * (1 - p * 0.5)).toFixed(3) + ')');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, rr, player.face - 0.9 + p * 1.2, player.face + 0.9 + p * 1.2);
      ctx.closePath();
      ctx.fill();
      if (player.impactT > 0) {   // V: импакт — кольцо по направлению удара
        const k = Math.max(0, player.impactT / 0.08);
        ctx.strokeStyle = 'rgba(255,240,200,' + (0.7 * k).toFixed(3) + ')';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x + Math.cos(player.face) * MELEE_RANGE * 0.8, y + Math.sin(player.face) * MELEE_RANGE * 0.8,
          10 * (1.4 - k), 0, 6.2832);
        ctx.stroke();
      }
    }
  }

  function drawWorld(night) {
    for (let i = 0; i < drawActive.length; i++) {
      const it = drawActive[i];
      switch (it.kind) {
        case 0: {
          const p = it.ref, def = PILES[p.t];
          ART.drawPile(ctx, p.t, it.px, it.py, {
            time: state.t,
            rnd: seededRnd(p.x * 31 + p.y * 17 + 5),
            hurt: 1 - p.hp / def.hp,
            depleted: p.dead ? 1 : 0
          });
          break;
        }
        case 1:
          ART.drawRock(ctx, it.px, it.py, it.ref.r, { rnd: seededRnd(it.ref.x * 13 + it.ref.y * 29) });
          break;
        case 2: drawStruct(it.ref, it.px, it.py, night); break;
        case 3: drawZombie(it.ref, it.px, it.py); break;
        case 4: drawPet(it.ref); break;
        case 5: drawPlayer(); break;
        case 6: drawNoteSprite(it.ref); break;
        case 7: {
          const p = it.ref;
          ART.drawProp(ctx, it.px, it.py, p.kind, { time: state.t, glow: dist(player.x, player.y, p.x, p.y) < 95 });
          break;
        }
      }
    }
  }

  /* записка на земле: листок с лёгким покачиванием */
  function drawNoteSprite(n) {
    const near = dist(n.x, n.y, player.x, player.y) < 95;
    ART.drawNote(ctx, n.x, n.y, { time: state.t, glow: near });
  }

  /* подсказка «✉ Записка» — рисуется поверх ночной темноты, чтобы её было видно */
  function drawNoteHints() {
    ctx.font = 'bold 12px system-ui';
    ctx.textAlign = 'center';
    for (const n of state.notes) {
      if (dist(n.x, n.y, player.x, player.y) > 95) continue;
      const bob = Math.sin(state.t * 2.4) * 2;
      // здесь экранные координаты: трансформация камеры уже сброшена
      const sx = n.x - cam.x, sy = n.y - cam.y;
      if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
      ctx.fillStyle = 'rgba(244,224,158,0.95)';
      ctx.fillText('✉ Записка', sx, sy - 26 + bob);
    }
    ctx.textAlign = 'left';
  }

  /* R3: торговцы в мире — человечки с мешком (мировые координаты, вызов внутри translate камеры) */
  function drawTraders() {
    for (const tr of traders()) {
      const fx = tr.x - cam.x, fy = tr.y - cam.y;
      if (fx < -60 || fx > W + 60 || fy < -60 || fy > H + 60) continue;
      ART.drawHuman(ctx, tr.x, tr.y, {
        phase: state.t * 0.6,
        face: Math.sin(state.t * 0.7 + tr.cx * 1.7) * 0.6,
        colors: { skin: '#e8d3b4', jacket: tr.def.jacket, pants: '#33404f', hair: '#3a2a1e' },
        scale: 1
      });
      ART.ell(ctx, tr.x + 11, tr.y + 3, 5, 6, '#6b4f34');   // мешок с товаром
      ART.ell(ctx, tr.x + 11, tr.y - 1, 2.4, 2.4, '#f0c05a');
    }
  }

  /* R3: имя торговца вблизи / значок 🪙 вдалеке — экранные координаты поверх темноты */
  function drawTraderHints() {
    ctx.textAlign = 'center';
    for (const tr of traders()) {
      const sx = tr.x - cam.x, sy = tr.y - cam.y;
      if (sx < -60 || sx > W + 60 || sy < -60 || sy > H + 60) continue;
      const bob = Math.sin(state.t * 2.2 + tr.cx) * 2;
      if (dist(tr.x, tr.y, player.x, player.y) < 150) {
        ctx.font = 'bold 12px system-ui';
        ctx.fillStyle = 'rgba(240,192,90,0.95)';
        ctx.fillText(tr.def.i + ' ' + tr.def.n, sx, sy - 32 + bob);
      } else {
        ctx.font = '10px system-ui';
        ctx.fillStyle = 'rgba(240,192,90,0.75)';
        ctx.fillText('🪙', sx, sy - 28 + bob);
      }
    }
    ctx.textAlign = 'left';
  }

  /* искры лута на земле — экранные координаты, поверх ночной темноты (как подсказки записок) */
  function drawLoot() {
    for (const l of state.loot) {
      const lx = l.x - cam.x, ly = l.y - cam.y;
      if (lx < -20 || lx > W + 20 || ly < -20 || ly > H + 20) continue;
      const pulse = 3 + Math.sin(state.t * 5) * 0.8;
      ART.ell(ctx, lx, ly - 4, pulse, pulse, l.def.col);
      ctx.globalAlpha = 0.35;
      ART.ell(ctx, lx, ly - 4, pulse + 3, pulse + 3, l.def.col);
      ctx.globalAlpha = 1;
      // вертикальный луч цветом редкости (виден с расстояния)
      ctx.fillStyle = l.def.col;
      ctx.globalAlpha = 0.25;
      ctx.fillRect(lx - 1.5, ly - 28, 3, 24);
      ctx.globalAlpha = 1;
      // плашка с именем и подсказкой — когда игрок в радиусе подбора
      const pr = pickupRadius();
      if (dist(lx, ly, player.x - cam.x, player.y - cam.y) < pr) {
        const bob = Math.sin(state.t * 2.4) * 2;
        ctx.textAlign = 'center';
        ctx.font = 'bold 11px system-ui';
        ctx.fillStyle = l.def.col;
        ctx.fillText(l.def.name, lx, ly - 34 + bob);
        ctx.font = '10px system-ui';
        ctx.fillStyle = '#fff';
        ctx.fillText('подобрать', lx, ly - 22 + bob);
        ctx.textAlign = 'left';
      }
    }
  }

  /* V: декали (кровь, гильзы) — список, рисуется каждый кадр, culling по видимой области */
  function drawDecals() {
    const x0 = cam.x - 60, x1 = cam.x + W + 60, y0 = cam.y - 60, y1 = cam.y + H + 60;
    for (const d of state.decals) {
      if (d.x < x0 || d.x > x1 || d.y < y0 || d.y > y1) continue;
      ctx.globalAlpha = d.a;
      ART.ell(ctx, d.x, d.y, d.r, d.r * 0.62, d.col);
    }
    ctx.globalAlpha = 1;
  }
  /* V: дневные мягкие тени построек — от «солнца», к ночи растворяются */
  function drawDayShadows(night) {
    const alpha = 0.18 * (1 - night);
    if (alpha < 0.015) return;
    const sa = sunDir(state.time);
    const dx = -Math.cos(sa) * 12, dy = 6 + Math.abs(Math.sin(sa)) * 5;
    const m = 110, x0 = cam.x - m, x1 = cam.x + W + m, y0 = cam.y - m, y1 = cam.y + H + m;
    for (const s of state.structs) {
      const px = s.x * TILE, py = s.y * TILE;
      if (px + TILE < x0 || px > x1 || py + TILE < y0 || py > y1) continue;
      ART.softShadow(ctx, px + TILE * 0.5 + dx, py + TILE * 0.95 + dy, TILE * 0.52, TILE * 0.22, alpha);
    }
  }

  /* V: трупы — падение в сторону удара (0.3с), fade (0.45с); лужа уже под ними */
  function drawCorpses() {
    const x0 = cam.x - 60, x1 = cam.x + W + 60, y0 = cam.y - 60, y1 = cam.y + H + 60;
    for (const c of state.corpses) {
      if (c.x < x0 || c.x > x1 || c.y < y0 || c.y > y1) continue;
      const fall = Math.min(1, c.t / 0.3);
      const fade = c.t > 0.3 ? Math.max(0, 1 - (c.t - 0.3) / 0.45) : 1;
      const sign = Math.cos(c.face) >= 0 ? 1 : -1;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(sign * fall * 1.5708);
      ctx.globalAlpha = fade;
      ART.drawZombie(ctx, c.type, 0, 0, { time: state.t, phase: 0, face: 0, dead: fall });
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawBulletsParts() {
    for (const b of state.bullets) {
      ctx.fillStyle = b.col;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.2832); ctx.fill();
    }
    for (const p of state.parts) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.col;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    /* V: гильзы и вспышки дула (culling по видимой области) */
    const vx0 = cam.x - 40, vx1 = cam.x + W + 40, vy0 = cam.y - 40, vy1 = cam.y + H + 40;
    for (const c of state.casings) {
      if (c.x < vx0 || c.x > vx1 || c.y < vy0 || c.y > vy1) continue;
      ctx.fillStyle = '#d9b23c';
      ctx.fillRect(c.x - 1.5, c.y - 1, 3, 2);
    }
    for (const f of state.flashes) {
      if (f.x < vx0 || f.x > vx1 || f.y < vy0 || f.y > vy1) continue;
      const k = f.life / f.max;
      const r = 6 + 8 * (1 - k);   // звезда растёт, пока гаснет
      ctx.globalAlpha = k;
      ctx.strokeStyle = f.col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(f.x - r, f.y); ctx.lineTo(f.x + r, f.y);
      ctx.moveTo(f.x, f.y - r); ctx.lineTo(f.x, f.y + r);
      const r2 = r * 0.55;
      ctx.moveTo(f.x - r2, f.y - r2); ctx.lineTo(f.x + r2, f.y + r2);
      ctx.moveTo(f.x - r2, f.y + r2); ctx.lineTo(f.x + r2, f.y - r2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const f of state.floats) {
      ctx.globalAlpha = Math.max(0, f.life);
      ctx.fillStyle = f.col;
      ctx.font = 'bold 13px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(f.txt, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawBuildGhost() {
    if (!state.build && !state.erase) return;
    const cell = state.ghostCell;
    if (!cell) return;
    const ok = state.build && ITEMS[state.build.item] ? canPlace(state.build.item, cell.x, cell.y) : false;
    const paint = state.paintCells;
    if (state.build && ITEMS[state.build.item] && ITEMS[state.build.item].cat === 'walls' && paint && paint.length > 1) {
      for (const c of paint) {
        ctx.fillStyle = 'rgba(126,224,129,0.22)';
        ctx.fillRect(c.x * TILE, c.y * TILE, TILE, TILE);
        ctx.strokeStyle = 'rgba(126,224,129,0.8)'; ctx.lineWidth = 2;
        ctx.strokeRect(c.x * TILE + 1, c.y * TILE + 1, TILE - 2, TILE - 2);
      }
      return;
    }
    ctx.fillStyle = ok ? 'rgba(126,224,129,0.28)' : 'rgba(230,99,90,0.28)';
    ctx.fillRect(cell.x * TILE, cell.y * TILE, TILE, TILE);
    ctx.strokeStyle = ok ? 'rgba(126,224,129,0.9)' : 'rgba(230,99,90,0.9)';
    ctx.lineWidth = 2;
    ctx.strokeRect(cell.x * TILE + 1, cell.y * TILE + 1, TILE - 2, TILE - 2);
  }

  /* V: чистая геометрия конуса — фонарик и прожектор */
  function inCone(px, py, cx, cy, ang, half, maxD) {
    const dx = px - cx, dy = py - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 > maxD * maxD) return false;
    let da = Math.atan2(dy, dx) - ang;
    while (da > Math.PI) da -= 6.2832;
    while (da < -Math.PI) da += 6.2832;
    return Math.abs(da) <= half;
  }
  /* V: прожектор — конус медленно сканирует сектор ±60°, фаза от seed постройки */
  function spotBaseAng(s) {
    return Math.atan2((s.y + 0.5) * TILE - WORLD_PX / 2, (s.x + 0.5) * TILE - WORLD_PX / 2);
  }
  function spotAng(s, t) {
    return spotBaseAng(s) + Math.sin(t * 0.5 + (s.seed || 0) * 6.28) * 1.047;
  }
  function spotSlowFactor(z) {   // зомби в конусе включённого прожектора — ×0.55
    for (const s of state.structs) {
      if (s.type !== 'spot_light' || !s.powered) continue;
      if (inCone(z.x, z.y, (s.x + 0.5) * TILE, (s.y + 0.5) * TILE, spotAng(s, state.t), 0.52, 260)) return 0.55;
    }
    return 1;
  }
  function flashlightOn() {   // V: фонарик героя — только ночью, чистый визуал
    return nightAmount() > 0.25 && !state.over && !state.riding;
  }
  /* V: мерцание огня — детерминированный шум f(t, seed), радиус/альфа источников */
  function flick(t, seed) {
    return 0.9 + 0.1 * Math.sin(t * 7 + seed * 13) * Math.sin(t * 3.7 + seed * 7);
  }
  /* V: «положение солнца» — угол для дневных теней (восток → запад за день) */
  function sunDir(time) {
    const dayT = clamp((time - 20) / (DAY_LEN - 40), 0, 1);
    return Math.PI * (0.12 + 0.76 * dayT);
  }
  /* V: цветные источники света для lighter-слоя (мировые координаты) */
  function lightSources(night) {
    const out = [];
    if (night <= 0.02) return out;
    for (const s of state.structs) {
      if (s.type === 'lamp' && s.powered) {
        const k = flick(state.t, s.seed || 0);
        out.push({ x: (s.x + 0.5) * TILE, y: (s.y + 0.5) * TILE, r: 135, col: '255,179,92', a: 0.25 * night * k });
      } else if (s.type === 'spot_light' && s.powered) {
        out.push({ x: (s.x + 0.5) * TILE, y: (s.y + 0.5) * TILE, r: 260, col: '207,232,255', a: 0.2 * night });
      }
    }
    for (const f of state.flashes) {   // выстрелы ночью вспыхивают светом
      out.push({ x: f.x, y: f.y, r: 90, col: f.col === '#9fe8ff' ? '159,232,255' : '255,217,138',
        a: 0.3 * night * (f.life / f.max) });
    }
    return out;
  }

  function drawNight(z) {
    const n = nightAmount();
    if (n <= 0.02) return;
    const lw = lightCanvas.width, lh = lightCanvas.height;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, lw, lh);
    lctx.fillStyle = 'rgba(5,8,24,' + (0.66 * n).toFixed(3) + ')';
    lctx.fillRect(0, 0, lw, lh);
    lctx.globalCompositeOperation = 'destination-out';
    /* дыры света едут вместе с миром: тот же зум, что и у картинки */
    if (z > 1.001) {
      const ax = (player.x - cam.x) * DPR, ay = (player.y - cam.y) * DPR;
      lctx.setTransform(z, 0, 0, z, (1 - z) * ax, (1 - z) * ay);
    }
    const hole = (wx, wy, r) => {
      const sx = (wx - cam.x) * DPR, sy = (wy - cam.y) * DPR, sr = r * DPR;
      const g = lctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.55, 'rgba(0,0,0,0.75)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath(); lctx.arc(sx, sy, sr, 0, 6.2832); lctx.fill();
    };
    hole(player.x, player.y, 165);
    for (const f of state.flashes) hole(f.x, f.y, 90);   // V: вспышки выстрелов ночью освещают
    for (const s of state.structs) {
      if (s.type === 'lamp' && s.powered) hole((s.x + 0.5) * TILE, (s.y + 0.5) * TILE, 135);
      if (s.type === 'solar' && !isNight()) hole((s.x + 0.5) * TILE, (s.y + 0.5) * TILE, 55);
    }
    if (flashlightOn()) {   // V: конус фонарика 65° / 150px в сторону взгляда
      const ang = player.face, half = 0.57, R = 150 * DPR;
      const sx = (player.x - cam.x) * DPR, sy = (player.y - cam.y) * DPR;
      const g = lctx.createRadialGradient(sx, sy, 0, sx, sy, R);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.6, 'rgba(0,0,0,0.5)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.moveTo(sx, sy);
      lctx.arc(sx, sy, R, ang - half, ang + half);
      lctx.closePath();
      lctx.fill();
    }
    for (const s of state.structs) {   // V: сканирующие конусы прожекторов
      if (s.type !== 'spot_light' || !s.powered) continue;
      const cx = (s.x + 0.5) * TILE, cy = (s.y + 0.5) * TILE;
      const sx = (cx - cam.x) * DPR, sy = (cy - cam.y) * DPR;
      if (sx < -300 * DPR || sy < -300 * DPR || sx > lw + 300 * DPR || sy > lh + 300 * DPR) continue;
      const ang = spotAng(s, state.t), half = 0.52, R = 260 * DPR;
      const g = lctx.createRadialGradient(sx, sy, 0, sx, sy, R);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.6, 'rgba(0,0,0,0.5)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.moveTo(sx, sy);
      lctx.arc(sx, sy, R, ang - half, ang + half);
      lctx.closePath();
      lctx.fill();
    }
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0, lw, lh, 0, 0, W, H);
    /* V: цветная подсветка источников (lighter) поверх ночной пелены */
    ctx.save();
    zoomScreen(ctx, z);
    ctx.globalCompositeOperation = 'lighter';
    for (const src of lightSources(n)) {
      const sx = src.x - cam.x, sy = src.y - cam.y;
      if (sx < -src.r || sy < -src.r || sx > W + src.r || sy > H + src.r) continue;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, src.r);
      g.addColorStop(0, 'rgba(' + src.col + ',' + src.a.toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + src.col + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, src.r, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
  }

  /* раскладка миникарты: под панелью показателей и выше джойстика */
  let miniMap = { x: 8, y: 214, size: 108 };
  function layoutMinimap() {
    const maxSize = Math.min(108, W * 0.29);
    const joyTop = H - 158;             // верх джойстика
    let x = 8, y = 214;                 // запасной вариант, если HUD недоступен
    let mRect = null;
    const m = dom.meters;
    if (m && typeof m.getBoundingClientRect === 'function') {
      const r = m.getBoundingClientRect();
      if (r && r.height > 0 && r.bottom > 0 && r.bottom < H) { mRect = r; y = r.bottom + 12; }
    }
    let size = maxSize;
    if (y + size > joyTop - 6) {
      // снизу места нет (альбомная ориентация) — уходим вправо от показателей
      if (mRect && mRect.right + 10 + size <= W - 10) {
        x = Math.round(mRect.right + 10); y = Math.round(mRect.top);
      } else {
        size = Math.max(48, joyTop - 6 - y);
        if (y + size > joyTop - 6) y = Math.max(110, joyTop - 6 - size);
      }
    }
    miniMap = { x: x, y: Math.round(y), size: Math.round(size) };
  }

  function drawMinimap() {
    const size = miniMap.size;
    const x0 = miniMap.x, y0 = miniMap.y;
    const sc = size / WORLD_W;
    ctx.save();
    // рамка
    ctx.fillStyle = 'rgba(8,12,10,0.76)';
    ART.roundRect(ctx, x0 - 4, y0 - 4, size + 8, size + 8, 11);
    ctx.fill();
    ctx.strokeStyle = 'rgba(126,224,129,0.22)'; ctx.lineWidth = 1;
    ctx.stroke();
    // местность
    ART.roundRect(ctx, x0, y0, size, size, 7);
    ctx.save();
    ctx.clip();
    ctx.drawImage(miniTerrain, x0, y0, size, size);
    ctx.fillStyle = 'rgba(6,10,8,0.16)';
    ctx.fillRect(x0, y0, size, size);
    for (const s of state.structs) {
      const it = ITEMS[s.type];
      ctx.fillStyle = it.power > 0 ? '#7ee0d0' : (it.power < 0 ? (s.powered ? '#f0c05a' : '#a35b52') : '#9aa79f');
      ctx.fillRect(x0 + s.x * sc, y0 + s.y * sc, Math.max(1.5, sc), Math.max(1.5, sc));
    }
    for (const z of state.zombies) {
      ctx.fillStyle = z.type === 'raider' ? '#ffb066' : '#e4635a';
      ctx.fillRect(x0 + (z.x / TILE) * sc - 1, y0 + (z.y / TILE) * sc - 1, 2, 2);
    }
    ctx.restore();
    // точка встречи: золотой маркер с пульсирующим кольцом
    if (state.radio && state.meet && !state.met) {
      const mx = x0 + state.meet.cx * sc, my = y0 + state.meet.cy * sc;
      ctx.fillStyle = '#f0c05a';
      ctx.beginPath(); ctx.arc(mx, my, 3.4, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(240,192,90,0.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(mx, my, 6 + Math.sin(state.t * 3) * 1.5, 0, 6.2832); ctx.stroke();
    }
    // R3: торговцы — золотые точки с кольцом на миникарте
    for (const tr of traders()) {
      const tx = x0 + (tr.x / TILE) * sc, ty = y0 + (tr.y / TILE) * sc;
      ctx.fillStyle = '#f0c05a';
      ctx.beginPath(); ctx.arc(tx, ty, 2.6, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(240,192,90,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(tx, ty, 4.6 + Math.sin(state.t * 2.5 + tr.cx) * 1.2, 0, 6.2832); ctx.stroke();
    }
    // игрок — стрелка по направлению взгляда
    const px = x0 + (player.x / TILE) * sc, py = y0 + (player.y / TILE) * sc;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(player.face + Math.PI / 2);
    ctx.fillStyle = 'rgba(6,12,8,0.7)';
    ctx.beginPath(); ctx.arc(0, 0, 5.2, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#9cf3a0';
    ctx.beginPath(); ctx.moveTo(0, -5.4); ctx.lineTo(3.8, 4.2); ctx.lineTo(0, 2.4); ctx.lineTo(-3.8, 4.2); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  /* тёплый закат/рассвет — для цветокоррекции */
  function sunsetAmount() {
    const t = state.time;
    if (t < DAY_LEN - 28) return 0;
    if (t < DAY_LEN + 8) return Math.min(1, (t - (DAY_LEN - 28)) / 36);
    if (t > CYCLE - 26) return Math.min(1, (t - (CYCLE - 26)) / 26);
    return 0;
  }

  /* ==================== ХИТ-ЗУМ (V9) ====================
     Зум — часть матрицы мира, а НЕ CSS-transform на #game.
     Причина: transform у полноэкранного position:fixed канваса пересоздаёт
     композитный слой — на телефоне в момент килла HUD (панель ресурсов,
     джойстик, кнопки действий) пропадал на 1–2 кадра.
     Формула: экран = z*(мир - cam) + (1-z)*(игрок - cam) — игрок не смещается. */
  function zoomNow() {
    return state.hitZoom > 0 ? zoomCurve(1 - state.hitZoom / 0.2) : 1;
  }
  /* мировые координаты → экран (для блока мира) */
  function applyWorldZoom(c, z) {
    if (z <= 1.001) { c.translate(-cam.x, -cam.y); return; }
    const ax = player.x - cam.x, ay = player.y - cam.y;
    c.transform(z, 0, 0, z, -z * cam.x + (1 - z) * ax, -z * cam.y + (1 - z) * ay);
  }
  /* экранные координаты вида (мир - cam) → экран с зумом (для оверлеев) */
  function zoomScreen(c, z) {
    if (z <= 1.001) return;
    const ax = player.x - cam.x, ay = player.y - cam.y;
    c.transform(z, 0, 0, z, (1 - z) * ax, (1 - z) * ay);
  }
  /* экран (CSS px) → мир — обратное преобразование зума */
  function screenToWorld(sx, sy, z) {
    const ax = player.x - cam.x, ay = player.y - cam.y;
    return { x: (sx - (1 - z) * ax) / z + cam.x, y: (sy - (1 - z) * ay) / z + cam.y };
  }

  function render() {
    const z = zoomNow();   // V: hit-zoom — часть матрицы мира, DOM не трогаем
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = '#0b0f0d';
    ctx.fillRect(0, 0, W, H);
    const night = nightAmount();
    ctx.save();
    applyWorldZoom(ctx, z);
    drawGround();
    drawDustLayer();
    drawDecals();        // V: лужи и гильзы — под сущностями
    drawDayShadows(night);
    drawCorpses();       // V: трупы — плоско на земле, под живыми
    buildDrawList();
    drawWorld(night > 0.25);
    drawTraders();
    drawLeafLayer();
    drawBulletsParts();
    drawBuildGhost();
    drawPrologueWorld(ctx);
    ctx.restore();
    // облачные тени медленно плывут по земле
    ART.drawCloudShadows(ctx, cam.x, cam.y, W, H, state.t);
    drawNight(z);
    /* экранные подсказки/лут/костёр считают координаты как (мир - cam) —
       применяем ту же формулу зума, что и к миру, иначе они отстанут от картинки */
    ctx.save();
    zoomScreen(ctx, z);
    drawLoot();
    // турель-дрон (R2) — экранные координаты с вычетом камеры
    if (state.drone) {
      const dx = state.drone.x - cam.x, dy = state.drone.y - cam.y;
      ART.ell(ctx, dx, dy, 6, 6, '#9fd4ff');
      ART.ell(ctx, dx, dy - 2, 3, 3, '#e8f6ff');
    }
    drawNoteHints();
    drawTraderHints();
    // костёр выживших (точка встречи) — экранные координаты с вычетом камеры
    if (state.radio && state.meet && !state.met) {
      const mfx = (state.meet.cx + 0.5) * TILE - cam.x;
      const mfy = (state.meet.cy + 0.5) * TILE - cam.y;
      if (mfx > -160 && mfx < W + 160 && mfy > -160 && mfy < H + 160) {
        ART.drawCampfire(ctx, mfx, mfy, state.t);
      }
    }
    ctx.restore();
    // птицы над миром (в дождь и туман прячутся)
    if (weatherAmt('rain') < 0.3 && weatherAmt('fog') < 0.5) ART.drawBirds(ctx, W, H, state.t, isNight());
    // атмосфера: закатная заливка, ночная дымка, погодные тинты, виньетка
    ART.grade(ctx, W, H, night, sunsetAmount(),
      { rain: weatherAmt('rain'), fog: weatherAmt('fog'), snow: weatherAmt('snow') });
    // погодные слои: дождь/ряби/лужи, туман, снег — поверх цветокоррекции
    ART.drawWeather(ctx, W, H, weather, state.t);
    if (state.flash > 0.01) {
      ctx.fillStyle = 'rgba(255,255,255,' + (0.30 * state.flash).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    // пылинки днём / светлячки ночью
    ART.drawMotes(ctx, W, H, state.t, isNight(), Math.random);
    drawGrain(night);   // V: плёночное зерно
    drawPrologueFx(ctx);   // этап2: полоса торможения / чёрный fade
    drawMinimap();
  }

  /* V: плёночное зерно — offscreen 128², паттерн со сдвигом раз в кадр */
  let grainPat = null, grainTried = false;
  function drawGrain(n) {
    if (!grainTried) {
      grainTried = true;
      try {
        const gc = document.createElement('canvas');
        gc.width = 128; gc.height = 128;
        const gx = gc.getContext('2d');
        const img = gx.createImageData(128, 128);
        const rg = seededRnd(4242);
        for (let i = 0; i < img.data.length; i += 4) {
          const v = 110 + Math.floor(rg() * 145);
          img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
          img.data[i + 3] = 255;
        }
        gx.putImageData(img, 0, 0);
        grainPat = ctx.createPattern(gc, 'repeat');
      } catch (e) { grainPat = null; }   // headless/старые браузеры — без зерна
    }
    if (!grainPat) return;
    const off = grainShift(state.t);
    ctx.save();
    ctx.globalAlpha = grainAlpha(n);
    ctx.globalCompositeOperation = 'overlay';
    ctx.translate(-off.x, -off.y);
    ctx.fillStyle = grainPat;
    ctx.fillRect(0, 0, W + 128, H + 128);
    ctx.restore();
  }

  /* ==================== HUD ==================== */
  let invBuilt = false;
  function buildInv() {
    dom.invBar.innerHTML = '';
    for (const k in RES) {
      const el = document.createElement(k === 'food' ? 'button' : 'div');
      el.className = 'res' + (k === 'food' ? ' clickable' : ''); el.id = 'res-' + k;
      el.innerHTML = RES[k].i + ' <span>' + RES[k].n + '</span> <b>0</b>';
      if (k === 'food') { el.title = 'Нажми, чтобы съесть'; el.onclick = () => eatFood(); }
      if (k === 'gold') { el.title = 'Монеты — трать у торговцев'; el.classList.add('gold'); }   // R3: не кликабельный
      dom.invBar.appendChild(el);
    }
    invBuilt = true;
  }
  function updateHUD() {
    if (!invBuilt) buildInv();
    // миникарта держится под панелью показателей (меряем не чаще раза в 0.5 с)
    if ((hudTick++ & 7) === 0) layoutMinimap();
    dom.dayLabel.textContent = 'День ' + state.day + weatherLabel();
    dom.waveLabel.textContent = 'Волна ' + state.wave;
    dom.killLabel.textContent = '☠ ' + state.kills;
    const pend = state.sp + state.tp;   // этап1: ожидающие очки (навыки + черты)
    if (dom.levelLabel) {
      dom.levelLabel.textContent = '⭐ ' + state.level + ' · Навыки' + (pend > 0 ? ' +' + pend : '');
      if (pend > 0) dom.levelLabel.classList.add('flash');
      else dom.levelLabel.classList.remove('flash');
    }
    if (dom.classLabel) dom.classLabel.textContent = CLASSES[state.cls].i + ' ' + CLASSES[state.cls].n;
    const reg = regionAt(Math.floor(player.x / TILE), Math.floor(player.y / TILE));
    state.region = reg;
    if (dom.regionLabel) dom.regionLabel.textContent = prologueActive() ? '📍 Трасса 47-км' : '📍 ' + REGIONS[reg].n;
    if (dom.btnBike) {
      dom.btnBike.classList.toggle('hidden', !state.bike);
      dom.btnBike.classList.toggle('on', !!state.riding);
    }
    if (dom.petLabel) {
      dom.petLabel.textContent = state.pet
        ? (PETS[state.pet.type].i + (state.pet.hungry ? ' голоден' : ''))
        : '';
      dom.petLabel.classList.toggle('hidden', !state.pet);
    }
    if (dom.armorLabel) {
      dom.armorLabel.textContent = state.armor ? '🛡' : '';
      dom.armorLabel.classList.toggle('hidden', !state.armor);
    }
    if (dom.noteChip) dom.noteChip.textContent = '📜 ' + foundCount() + '/' + storyTotal();
    if (dom.stabChip) dom.stabChip.textContent = '🫀 ' + (state.campaign.stability != null ? state.campaign.stability : 50);
    dom.hpFill.style.width = clamp(player.hp / player.maxHp * 100, 0, 100) + '%';
    dom.hpText.textContent = Math.max(0, Math.round(player.hp)) + '/' + player.maxHp;
    dom.foodFill.style.width = clamp(player.food, 0, 100) + '%';
    dom.foodText.textContent = Math.max(0, Math.round(player.food));
    const net = state.net;
    const pct = net.cap ? clamp(net.energy / net.cap * 100, 0, 100) : 0;
    dom.powerText.textContent = (net.gen >= 0 ? '+' : '') + net.gen + ' / -' + net.use + (net.cap ? ' • ' + Math.round(pct) + '%' : '');
    dom.powerFill.style.width = (net.cap ? pct : clamp(net.gen, 0, 100)) + '%';
    for (const k in RES) {
      const el = $('res-' + k);
      if (!el) continue;
      const b = el.querySelector('b');
      if (k === 'gold') { b.textContent = state.gold; continue; }   // R3: монеты — не ресурс, «low» не горит
      b.textContent = Math.floor(state.inv[k] || 0);
      el.classList.toggle('low', (state.inv[k] || 0) <= 0);
    }
    // хотбар умений: существующие кнопки обновляем, не пересоздаём
    for (const [id, name] of [['skDash', 'dash'], ['skHeal', 'heal'], ['skDrone', 'drone']]) {
      const b = dom[id], a = ABILITY[name];
      if (!b) continue;
      const open = abOpen(name);
      b.classList.toggle('hidden', !open);
      if (!open) { b.classList.remove('cool'); continue; }
      const cd = state.abcd[name];
      if (!b._cdEl) { b._cdEl = document.createElement('span'); b._cdEl.className = 'cd'; b.appendChild(b._cdEl); }
      b._cdEl.textContent = cd > 0 ? Math.ceil(cd) : '';
      b._cdEl.style.display = cd > 0 ? '' : 'none';
      b.classList.toggle('cool', cd > 0 || state.net.energy < a.cost);
    }
  }

  /* ==================== ЗАДАНИЯ ==================== */
  function renderQuests() {
    if (!dom.questList) return;
    dom.questList.innerHTML = '';
    for (const q of QUESTS) {
      const prog = Math.min(q.need, state.questP[q.type] || 0);
      const done = !!state.questDone[q.id];
      const pct = Math.round(prog / q.need * 100);
      const el = document.createElement('div');
      el.className = 'quest' + (done ? ' done' : '');
      el.innerHTML = '<div class="qhead"><b>' + q.n + '</b><span>' + (done ? '✅ Готово' : prog + ' / ' + q.need) + '</span></div>' +
        '<div class="qdesc">' + q.d + '</div>' +
        '<div class="qbar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="qrew">Награда: ' + Object.keys(q.reward).map(k => RES[k].i + ' ' + q.reward[k]).join('  ') + '  •  ⭐ ' + q.xp + ' XP</div>';
      dom.questList.appendChild(el);
    }
  }

  /* ==================== ВЫБОР КЛАССА ==================== */
  function renderClassPick() {
    if (!dom.classPick) return;
    dom.classPick.innerHTML = '';
    for (const id in CLASSES) {
      const c = CLASSES[id];
      const b = document.createElement('button');
      b.className = 'cls' + (state.cls === id ? ' on' : '');
      b.innerHTML = '<div class="clsi">' + c.i + '</div><div class="clsn">' + c.n + '</div>' +
        '<div class="clsd">' + c.d + '</div><div class="clsb">' + c.bonus + '</div>';
      b.onclick = () => { state.cls = id; renderClassPick(); };
      dom.classPick.appendChild(b);
    }
  }
  function applyClassBonuses() {
    if (state.bonusApplied) return;
    state.bonusApplied = true;
    if (state.cls === 'survivor') { state.inv.wood += 15; state.inv.scrap += 15; state.inv.ammo += 10; }
    if (state.cls === 'engineer') { state.inv.elec += 6; state.inv.scrap += 8; }
    if (state.cls === 'builder') { state.inv.wood += 25; state.inv.scrap += 5; }
    if (state.cls === 'hunter') { state.inv.ammo += 25; state.inv.scrap += 10; }
    if (state.cls === 'medic') { state.inv.food += 8; state.inv.wood += 10; state.inv.scrap += 5; }
  }

  /* ==================== ПАНЕЛЬ КРАФТА ==================== */
  function renderTabs() {
    dom.buildTabs.innerHTML = '';
    for (const c of CATS) {
      const b = document.createElement('button');
      b.className = 'tab' + (state.cat === c.id ? ' on' : '');
      b.textContent = c.n;
      b.onclick = () => { state.cat = c.id; renderTabs(); renderBuildList(); };
      dom.buildTabs.appendChild(b);
    }
  }
  function costHtml(cost) {
    let h = '';
    for (const k in cost) {
      const have = state.inv[k] || 0;
      h += '<span class="' + (have < cost[k] ? 'no' : '') + '">' + RES[k].i + ' ' + cost[k] + '</span>';
    }
    return h;
  }
  function useItem(id) {
    const it = ITEMS[id];
    if (it.req && !hasStation(id)) { toast('🔧 Сначала построй: ' + ITEMS[it.req].n); return; }
    if (!canAfford(costOf(id))) { toast('Не хватает ресурсов'); return; }
    pay(costOf(id));
    if (id === 'medkit') { player.hp = Math.min(player.maxHp, player.hp + 45); toast('+45 ❤'); sfx.pick(); }
    else if (id === 'ammo_box') { state.inv.ammo += 8; toast('+8 патронов'); sfx.pick(); }
    else if (id === 'repair') {
      let best = null, bd = 170 * 170;
      for (const s of state.structs) {
        if (s.hp >= s.maxHp) continue;
        const dx = (s.x + 0.5) * TILE - player.x, dy = (s.y + 0.5) * TILE - player.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bd) { bd = d2; best = s; }
      }
      if (!best) { toast('Рядом нет повреждённых построек'); state.inv.wood += 1; state.inv.scrap += 1; return; }
      best.hp = Math.min(best.maxHp, best.hp + 80);
      toast('🔧 Починено: +80 HP');
      sfx.build();
    }
    else if (id === 'cloth_armor' || id === 'iron_armor') {
      state.armor = { type: id, reduce: it.armor };
      toast('🛡 ' + it.n + ' надета (−' + Math.round(it.armor * 100) + '% урона)');
      sfx.pick();
    }
    else if (id === 'dog' || id === 'wolf' || id === 'eagle') buyPet(id);
    else if (id === 'bike') {
      state.bike = { fuelT: 12 };
      toast('🛵 Скутер собран! Жми 🚲, чтобы ехать');
      sfx.pick();
    }
    renderBuildList(); updateHUD();
  }
  function renderBuildList() {
    dom.buildList.innerHTML = '';
    for (const id in ITEMS) {
      const it = ITEMS[id];
      if (it.hidden) continue;   // этап2: служебные структуры (car_wreck) не крафтятся
      if (it.cat !== state.cat) continue;
      const cost = costOf(id);
      const needStation = it.req && !hasStation(id);
      const b = document.createElement('button');
      b.className = 'card' + (state.build && state.build.item === id ? ' on' : '') +
        (canAfford(cost) && !needStation ? '' : ' poor');
      const reqTxt = it.req
        ? (needStation ? '<div class="req">🔧 Нужна: ' + ITEMS[it.req].n + '</div>' : '<div class="req ok">✓ есть: ' + ITEMS[it.req].n + '</div>')
        : '';
      b.innerHTML = '<div class="cname">' + it.n + '</div><div class="cdesc">' + it.d + '</div>' +
        reqTxt + '<div class="costs">' + costHtml(cost) + '</div>' +
        (it.use ? '<span class="cact">Использовать</span>' : '<span class="cact">Построить →</span>');
      // рисованная иконка предмета
      const ic = document.createElement('canvas');
      ic.className = 'cicon';
      ic.width = 80; ic.height = 80;
      ic.style.width = '40px'; ic.style.height = '40px';
      ART.drawIcon(ic.getContext('2d'), id, 80);
      b.appendChild(ic);
      b.onclick = () => {
        if (it.use) { useItem(id); return; }
        if (needStation) { toast('🔧 Сначала построй: ' + ITEMS[it.req].n); return; }
        const miss = missingOf(id);
        if (miss.length && !(state.build && state.build.item === id)) {
          toast('Не хватает: ' + miss.join(', '));
        }
        state.erase = false;
        state.build = state.build && state.build.item === id ? null : { item: id };
        dom.btnEraseTool.classList.remove('on');
        renderBuildList();
        if (state.build) closeSheet();
        updateHint();
      };
      dom.buildList.appendChild(b);
    }
  }
  function updateHint() {
    if (state.erase) {
      dom.buildHint.textContent = '🧹 Снос: коснись постройки — вернётся половина ресурсов';
      dom.buildBarText.textContent = '🧹 Снос: коснись постройки';
      dom.buildBar.classList.remove('hidden');
      return;
    }
    if (!state.build) {
      dom.buildHint.textContent = 'Выберите предмет';
      dom.buildBar.classList.add('hidden');
      return;
    }
    const it = ITEMS[state.build.item];
    dom.buildHint.textContent = '🛠 ' + it.n + ' — ' + costLine(state.build.item) + ' — коснись карты' + (it.cat === 'walls' ? ' (можно тянуть штрихом)' : '');
    dom.buildBarText.textContent = '🛠 ' + it.n + ' · ' + costLine(state.build.item);
    dom.buildBar.classList.remove('hidden');
  }
  function openBuild() {
    dom.buildPanel.classList.remove('hidden');
    renderTabs(); renderBuildList(); updateHint();
  }
  function closeBuild() {
    dom.buildPanel.classList.add('hidden');
    state.build = null; state.erase = false; state.paintCells = null;
    dom.btnEraseTool.classList.remove('on');
    renderBuildList(); updateHint();
  }
  function closeSheet() { dom.buildPanel.classList.add('hidden'); }

  /* ==================== ВВОД ==================== */
  function setupJoy() {
    const base = dom.joy, knob = dom.joyKnob;
    let id = null, cx = 0, cy = 0;
    const R = 46;
    const start = e => {
      const rect = base.getBoundingClientRect();
      cx = rect.left + rect.width / 2; cy = rect.top + rect.height / 2;
      id = e.pointerId; base.setPointerCapture(id); move(e);
    };
    const move = e => {
      if (id !== e.pointerId) return;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx = dx / d * R; dy = dy / d * R; }
      knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      input.joy.x = dx / R; input.joy.y = dy / R;
      state.moveTarget = null;
    };
    const end = e => {
      if (id !== e.pointerId) return;
      id = null; knob.style.transform = ''; input.joy.x = 0; input.joy.y = 0;
    };
    base.addEventListener('pointerdown', start);
    base.addEventListener('pointermove', move);
    base.addEventListener('pointerup', end);
    base.addEventListener('pointercancel', end);
  }

  function worldCell(e) {
    const rect = canvas.getBoundingClientRect();
    const w = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, zoomNow());
    return { x: Math.floor(w.x / TILE), y: Math.floor(w.y / TILE), wx: w.x, wy: w.y };
  }

  function setupCanvas() {
    let down = false, startCell = null, lastCell = null, moved = 0, downX = 0, downY = 0;
    canvas.addEventListener('pointerdown', e => {
      down = true; moved = 0; downX = e.clientX; downY = e.clientY;
      const c = worldCell(e);
      startCell = { x: c.x, y: c.y }; lastCell = startCell;
      state.ghostCell = startCell;
      state.paintCells = [startCell];
    });
    canvas.addEventListener('pointermove', e => {
      const c = worldCell(e);
      state.ghostCell = { x: c.x, y: c.y };
      if (down) {
        moved = Math.max(moved, Math.hypot(e.clientX - downX, e.clientY - downY));
        if (state.build && ITEMS[state.build.item] && ITEMS[state.build.item].cat === 'walls') {
          lastCell = { x: c.x, y: c.y };
          state.paintCells = lineCells(startCell.x, startCell.y, lastCell.x, lastCell.y).map(c => ({ x: c[0], y: c[1] }));
        }
      }
    });
    canvas.addEventListener('pointerup', e => {
      down = false;
      const c = worldCell(e);
      // тап по луту/торговцу/записке — подбираем/торгуем/читаем (даже если включён режим постройки);
      // порядок: пропсы пролога → машина-хаб → лут → торговец → записка
      if (moved < 14) {
        const pp = nearestProp(c.wx, c.wy, 62);
        if (pp) { tapProp(pp); return; }
        const cw = state.structs.find(s => s.type === 'car_wreck' &&
          Math.abs((s.x + .5) * TILE - c.wx) < 52 && Math.abs((s.y + .5) * TILE - c.wy) < 52);
        if (cw) { openCarHub(); return; }
        const lt = nearestLoot(c.wx, c.wy, pickupRadius());
        if (lt) { pickLoot(lt); return; }
        const tr = nearestTrader(c.wx, c.wy, 62);
        if (tr) { openTrade(tr); return; }
        const nt = nearestNote(c.wx, c.wy, 62);
        if (nt) { openNote(nt); return; }
      }
      if (state.build) {
        const it = ITEMS[state.build.item];
        const cells = (it.cat === 'walls' && moved > 12)
          ? lineCells(startCell.x, startCell.y, c.x, c.y)
          : [[c.x, c.y]];
        let done = 0, miss = null, reason = '';
        for (const cc of cells) {
          if (tryPlace(state.build.item, cc[0], cc[1])) { done++; continue; }
          const m = missingOf(state.build.item);
          if (m.length) { miss = m; break; }
          if (structAt(cc[0], cc[1])) { reason = 'Тут уже стоит постройка'; break; }
          if (noteAtCell(cc[0], cc[1])) { reason = 'Здесь лежит записка — сначала прочитай'; break; }
          if (pileAt(cc[0], cc[1])) { reason = 'Тут ресурсы — сначала собери их'; break; }
          if (!cellInRange(cc[0], cc[1])) { reason = 'Слишком далеко — подойди ближе'; break; }
          reason = 'Не получилось поставить';
        }
        if (done) toast('✓ ' + it.n + (done > 1 ? ' ×' + done : ''));
        else if (miss) toast('Не хватает: ' + miss.join(', '));
        else toast(reason || 'Не получилось поставить');
        state.paintCells = null;
        renderBuildList();
        return;
      }
      if (state.erase) {
        const s = structAt(c.x, c.y);
        if (s) {
          refund(ITEMS[s.type].cost, 0.5);
          removeStruct(s);
          toast('Снесено');
        }
        return;
      }
      // обычный тап: собрать ресурс или идти
      if (moved < 14) {
        const p = nearestPile(c.wx, c.wy, 60);
        if (p) { hitPile(p); return; }
        state.moveTarget = { x: c.wx, y: c.wy };
      }
    });
    canvas.addEventListener('pointercancel', () => { down = false; state.paintCells = null; });
  }

  function setupButtons() {
    const hold = (el, onDown, onUp) => {
      el.addEventListener('pointerdown', e => { e.preventDefault(); onDown(); });
      el.addEventListener('pointerup', e => { e.preventDefault(); if (onUp) onUp(); });
      el.addEventListener('pointerleave', () => { if (onUp) onUp(); });
    };
    hold(dom.btnAttack, () => { input.attack = true; dom.btnAttack.classList.add('active'); },
      () => { input.attack = false; dom.btnAttack.classList.remove('active'); });
    hold(dom.btnHarvest, () => { input.harvest = true; harvest(); }, () => { input.harvest = false; state.harvestT = 0; });
    dom.btnCraft.onclick = () => { if (dom.buildPanel.classList.contains('hidden')) openBuild(); else closeBuild(); };
    dom.btnCloseBuild.onclick = closeBuild;
    dom.btnEraseTool.onclick = () => {
      state.erase = !state.erase;
      state.build = null;
      dom.btnEraseTool.classList.toggle('on', state.erase);
      if (state.erase) { closeSheet(); toast('🧹 Режим сноса'); }
      updateHint();
    };
    dom.btnCancelBuild.onclick = () => {
      state.build = null; state.erase = false; state.paintCells = null;
      dom.btnEraseTool.classList.remove('on');
      updateHint();
    };
  }
  function closeBuildSilently() {
    dom.buildPanel.classList.add('hidden');
    state.paintCells = null;
  }
  /* Скрытый отладочный канал для автотестов */
  function initDebug() {
    const d = document.createElement('div');
    d.id = 'dbg'; d.style.display = 'none';
    document.body.appendChild(d);
  }
  function dumpDebug() {
    const d = $('dbg');
    if (!d) return;
    d.textContent = JSON.stringify({
      started: state.started, day: state.day, wave: state.wave, kills: state.kills,
      structs: state.structs.length, occ: state.occ.size, zombies: state.zombies.length,
      build: state.build ? state.build.item : null, erase: state.erase,
      wood: state.inv.wood, scrap: state.inv.scrap, elec: state.inv.elec, ammo: state.inv.ammo, food: state.inv.food,
      hp: Math.round(player.hp), hunger: Math.round(player.food),
      px: Math.round(player.x), py: Math.round(player.y),
      gen: state.net.gen, use: state.net.use, energy: Math.round(state.net.energy), cap: state.net.cap,
      notes: state.notes.length, found: foundCount()
    });
  }

  /* ==================== СОХРАНЕНИЕ ==================== */
  function save() {
    try {
      const data = {
        v: 10, w: WORLD_W, seed: state.seed, day: state.day, time: state.time, wave: state.wave, kills: state.kills,
        inv: state.inv, cls: state.cls, xp: state.xp, level: state.level,
        pet: state.pet, armor: state.armor, bike: state.bike,
        questP: state.questP, questDone: state.questDone, bonusApplied: state.bonusApplied,
        found: state.found,
        radio: state.radio, met: state.met,
        meet: state.meet,
        equip: state.equip, bag: state.bag, lootN: state.lootN,   // лут на земле не сохраняется (теряется при выходе) — осознанно
        skills: state.skills, sp: state.sp,   // R2: навыки (abcd/energyDebt/drone — транзиент, не сохраняются)
        traits: state.traits, tp: state.tp,   // этап1/5: характеристики и очки черт
        perks: state.perks, npcs: state.npcs, campaign: state.campaign,   // этап1/5: перки, NPC, флаги кампании
        props: state.props.map(p => ({ id: p.id, x: p.x, y: p.y, kind: p.kind, used: !!p.used })),   // этап2: пропсы пролога
        gold: state.gold,   // R3: монеты
        buyN: state.buyN,   // R3: счётчик покупок талисмана — держит id уникальными между сессиями
        notes: state.notes.map(n => ({ id: n.id, cx: n.cx, cy: n.cy })),
        player: { x: player.x, y: player.y, hp: player.hp, food: player.food, maxHp: player.maxHp },
        structs: state.structs.map(s => ({ t: s.type, x: s.x, y: s.y, hp: s.hp, e: s.energy || 0 })),
        // d — остаток до восстановления точки (в секундах), а не абсолютное время
        piles: state.piles.map(p => ({ x: p.x, y: p.y, t: p.t, hp: p.hp, d: p.dead ? Math.max(0, p.dead - state.t) : 0 }))
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      toast('💾 Сохранено');
    } catch (e) { toast('Не удалось сохранить'); }
  }
  function hasSave() {
    try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; }
  }
  function load() {
    let data;
    try { data = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return false; }
    if (!data || (data.v !== 1 && data.v !== 2 && data.v !== 3 && data.v !== 4 && data.v !== 5 && data.v !== 6 && data.v !== 7 && data.v !== 8 && data.v !== 9 && data.v !== 10)) return false;
    // мир вырос с 64 до 72 — сдвигаем старые координаты к новому центру
    const shift = data.v >= 3 ? 0 : (WORLD_W - 64) / 2;
    state.seed = data.seed || state.seed;
    generateWorld(state.seed);
    state.day = data.day || 1; state.time = data.time || 60; state.wave = data.wave || 0; state.kills = data.kills || 0;
    state.inv = Object.assign({ wood: 0, scrap: 0, elec: 0, food: 0, ammo: 0 }, data.inv || {});
    state.cls = CLASSES[data.cls] ? data.cls : 'survivor';
    state.xp = data.xp || 0; state.level = data.level || 1;
    state.pet = data.pet || null;
    state.armor = data.armor || null;
    state.bike = data.bike || null;
    state.questP = data.questP || { gather: 0, kills: 0, build: 0, night: 0 };
    state.questDone = data.questDone || {};
    state.bonusApplied = !!data.bonusApplied;
    state.found = data.found || {};
    state.radio = !!data.radio;
    state.met = !!data.met;
    state.meet = data.meet || null;
    state.equip = data.equip || { weapon: null, armor: null, trinket: null };
    state.bag = data.bag || [];
    state.lootN = data.lootN || 0;
    state.skills = data.skills || { combat: 0, survival: 0, tech: 0 };   // R2
    state.sp = data.sp || 0;   // R2
    if (data.v < 7) state.sp = Math.max(0, (data.level || 1) - 1);   // R2: миграция — считаем, что очки копились с 1 уровня
    state.gold = data.gold || 0;   // R3: миграция v7→v8 — монет ещё не было, золото с нуля
    state.buyN = data.buyN || 0;   // R3: без него повторная покупка даст дубликат id талисмана
    /* этап1/5: RPG-поля кампании; миграция v<9 — ретроактивные очки черт, как sp-миграция v<7 */
    state.traits = data.traits || { STR: 1, PER: 1, END: 1, CHA: 1, INT: 1 };
    state.tp = data.tp || 0;
    if (data.v < 9) state.tp = Math.max(0, (data.level || 1) - 1);
    state.perks = data.perks || {};
    state.npcs = data.npcs || [];
    state.campaign = data.campaign || {};
    if (data.v < 10) {
      // старые сейвы (уже песочница): пролог не навязываем, дефолты кампании
      state.campaign.stability = state.campaign.stability != null ? state.campaign.stability : 50;
      state.campaign.lazarus = state.campaign.lazarus || null;
      state.campaign.prologue = null;
    }
    state.props = (data.props || []).map(p => ({ id: p.id, x: p.x, y: p.y, kind: p.kind, used: !!p.used }));
    if (!prologueActive() && !state.campaign.lazarus) state.props = [];
    if (!prologueActive() && state.campaign.lazarus === 'left') {
      const c = carPos(); addDecal(c.x, c.y, 26, '#5a2a22');   // пятно на месте аварии персистентно по флагу
    }
    if (data.v < 5) {
      // старые сейвы: точку встречи восстанавливаем детерминированно
      if (state.radio && !state.meet) state.meet = pickMeetCell();
    }
    state.notes = [];
    if (data.player) {
      player.x = data.player.x + shift * TILE; player.y = data.player.y + shift * TILE;
      player.hp = data.player.hp; player.food = data.player.food;
      if (data.player.maxHp) player.maxHp = data.player.maxHp;
    }
    state.structs = []; state.occ.clear();
    for (const s of data.structs || []) {
      if (!ITEMS[s.t]) continue;
      const ns = addStruct(s.t, s.x + shift, s.y + shift, 1);
      ns.hp = s.hp; ns.energy = s.e || 0;
    }
    if (data.piles) {
      for (const p of data.piles) {
        const ex = state.piles.find(q => q.x === p.x + shift && q.y === p.y + shift && q.t === p.t);
        if (ex) {
          ex.hp = p.hp;
          // в старых версиях d хранилось как абсолютное время — просто обнуляем
          ex.dead = data.v >= 3 ? (p.d ? state.t + p.d : 0) : 0;
        }
      }
    }
    // записки: восстанавливаем их места, добираем новые (например, если сменился день)
    if (data.v >= 4 && data.notes) {
      for (const n of data.notes) {
        if (!noteDef(n.id) || state.found[n.id]) continue;
        if (state.notes.some(q => q.id === n.id)) continue;
        state.notes.push({
          id: n.id, cx: n.cx, cy: n.cy,
          x: (n.cx + 0.5) * TILE, y: (n.cy + 0.5) * TILE
        });
      }
    }
    syncNotes();
    renderJournal();
    return true;
  }
  function resetGame() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
    state.day = 1; state.time = 60; state.wave = 0; state.kills = 0; state.t = 0;
    state.inv = { wood: 30, scrap: 25, elec: 2, food: 8, ammo: 30, alloy: 0, isotope: 0 };
    state.zombies = []; state.bullets = []; state.parts = []; state.floats = [];
    state.decals = []; state.corpses = []; state.flashes = []; state.casings = [];   // V: транзиент
    state.hitStop = 0; state.hitZoom = 0;
    state.leaves = []; state.dust = [];
    state.xp = 0; state.level = 1; state.pet = null; state.armor = null; state.bike = null;
    state.riding = false; state.bonusApplied = false;
    state.questP = { gather: 0, kills: 0, build: 0, night: 0 };
    state.questDone = {};
    state.found = {};
    state.radio = false; state.meet = null; state.met = false;
    state.notes = [];
    state.loot = []; state.lootN = 0;   // новая игра: чистая цепочка роллов лута
    state.equip = { weapon: null, armor: null, trinket: null }; state.bag = [];  // R1: слоты и сумка пусты
    state.sp = 0; state.skills = { combat: 0, survival: 0, tech: 0 };   // R2: навыки сброшены
    state.traits = { STR: 1, PER: 1, END: 1, CHA: 1, INT: 1 }; state.tp = 0;   // этап1: черты сброшены
    state.perks = {}; state.npcs = [];   // этап1: перки, NPC
    state.campaign = newCampaign(); state.props = [];   // этап2: кампания — новая игра всегда с пролога (сцена 0)
    state.gold = 0;   // R3: монеты сброшены
    state.buyN = 0;   // R3: счётчик покупок сброшен (сумка пуста)
    state.abcd = { dash: 0, heal: 0, drone: 0 }; state.drone = null;    // R2: умения сброшены
    state.energyDebt = 0;   // R2: энергодолг — транзиент, в save() не пишется
    player.maxHp = 100; player.hp = 100; player.food = 100;
    player.dashT = 0;   // R2: рывок не должен переживать рестарт
    generateWorld(state.seed);
    if (state.campaign.prologue) { spawnScene0Props(); state.time = DAY_LEN + 40; }   // этап2: новая игра — сцена 0 ночью
    applyClassBonuses();
    renderQuests();
    renderJournal();
    updateHUD();
    toast('Новая игра');
  }

  function gameOver() {
    if (state.over) return;
    state.over = true;
    dom.overStats.innerHTML = 'Дней прожито: <b>' + state.day + '</b><br>Убито зомби: <b>' + state.kills +
      '</b><br>Волн пережито: <b>' + state.wave + '</b>';
    dom.overOverlay.classList.remove('hidden');
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
  }

  /* ==================== ГЛАВНЫЙ ЦИКЛ ==================== */
  let last = performance.now();
  function hitStopScale(rawDt) {   // V: множитель dt при стоп-кадре (0.15 → плавный возврат к 1)
    if (state.hitStop <= 0) return 1;
    const k = Math.min(1, state.hitStop / HIT_STOP_T);
    return HIT_STOP_SCALE + (1 - HIT_STOP_SCALE) * (1 - k);
  }
  /* V: кино-слой — чистые функции (экспортируются для тестов) */
  function grainShift(t) {   // детерминированный сдвиг зерна от времени
    const r = seededRnd(Math.floor(t * 61.8) + 777)();
    return { x: Math.floor(r * 128), y: Math.floor(r * 128) };
  }
  function grainAlpha(n) { return n > 0.5 ? 0.08 : 0.05; }
  function zoomCurve(k) { return 1 + 0.06 * Math.sin(k * Math.PI); }
  function loop(nowMs) {
    requestAnimationFrame(loop);
    let dt = (nowMs - last) / 1000; last = nowMs;
    if (dt > 0.05) dt = 0.05;
    if (state.started && !state.paused && !state.over) {
      state.hitStop = Math.max(0, state.hitStop - dt);   // V: таймеры кино — по реальному времени
      state.hitZoom = Math.max(0, state.hitZoom - dt);
      dt *= hitStopScale(dt);
      state.t += dt;
      updatePlayer(dt);
      updatePet(dt);
      updateZombies(dt);
      updateBullets(dt);
      updateStructures(dt);
      updatePower(dt);
      updateWaves(dt);
      updateParts(dt);
      updateAmbient(dt);
      updateWeather(dt);
      updateAbilities(dt);
      if (state.radio && state.meet && !state.met) {
        const mdx = player.x - (state.meet.cx + 0.5) * TILE;
        const mdy = player.y - (state.meet.cy + 0.5) * TILE;
        if (mdx * mdx + mdy * mdy < (2 * TILE) * (2 * TILE)) showEpilogue();
      }
      state.flash = Math.max(0, state.flash - dt * 1.1);
      const nightNow = isNight();
      const regNow = state.region;
      sfx.ambTick(dt,
        weatherAmt('rain'), weatherAmt('fog'), ART.windAt(player.x, player.y, state.t),
        nightNow, weatherAmt('clear'), regNow);
      regrowPiles();
      updateCamera(dt);
    }
    hudT -= dt;
    if (hudT <= 0) { hudT = 0.1; updateHUD(); dumpDebug(); }
    render();
  }
  let hudT = 0, hudTick = 0;

  /* ==================== СТАРТ ==================== */
  function init() {
    resize();
    initDebug();
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', e => {
      keys[e.key.toLowerCase()] = true;
      if (e.key === ' ') { e.preventDefault(); input.attack = true; }
      if (e.key.toLowerCase() === 'e') harvest();
      if (e.key.toLowerCase() === 'b') dom.buildPanel.classList.contains('hidden') ? openBuild() : closeBuild();
      if (e.key === '1') ability('dash');                      // хотбар умений с клавиатуры
      else if (e.key === '2') ability('heal');
      else if (e.key === '3') ability('drone');
      if (e.key === 'Escape') { closeDialog(); closeBuild(); dom.menuOverlay.classList.add('hidden'); dom.helpOverlay.classList.add('hidden'); closeFinale(); closeLetter(); closeJournal(); closeChar(); closeSkills(); closeTrade(); }
    });
    window.addEventListener('keyup', e => {
      keys[e.key.toLowerCase()] = false;
      if (e.key === ' ') input.attack = false;
    });
    window.addEventListener('blur', () => { input.attack = false; input.harvest = false; input.joy.x = 0; input.joy.y = 0; });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { state.paused = true; try { localStorage.setItem(SAVE_KEY + '_auto', localStorage.getItem(SAVE_KEY)); } catch (e) {} }
      else state.paused = readingOpen();
    });

    setupJoy(); setupCanvas(); setupButtons();
    renderClassPick();
    renderQuests();
    renderJournal();

    dom.btnStart.onclick = () => {
      sfx.init();
      if (!prologueActive()) resetGame();   // этап2: «Начать» при активном сейве = новая игра → пролог
      applyClassBonuses();
      dom.startOverlay.classList.add('hidden');
      state.started = true; state.paused = false;
      last = performance.now();
    };
    dom.btnContinue.onclick = () => {
      sfx.init();
      if (!load()) { toast('Сохранение не найдено'); return; }
      dom.startOverlay.classList.add('hidden');
      state.started = true; state.paused = false;
      last = performance.now();
      toast('Загружено сохранение');
    };
    dom.btnContinue.style.display = hasSave() ? '' : 'none';

    dom.btnMenu.onclick = () => dom.menuOverlay.classList.remove('hidden');
    dom.btnHelp.onclick = () => dom.helpOverlay.classList.remove('hidden');
    if (dom.btnStartHelp) dom.btnStartHelp.onclick = () => dom.helpOverlay.classList.remove('hidden');
    dom.btnCloseHelp.onclick = () => dom.helpOverlay.classList.add('hidden');
    dom.btnMenuHelp.onclick = () => { dom.menuOverlay.classList.add('hidden'); dom.helpOverlay.classList.remove('hidden'); };
    if (dom.btnQuests) dom.btnQuests.onclick = () => { renderQuests(); dom.questsOverlay.classList.remove('hidden'); };
    if (dom.btnCloseQuests) dom.btnCloseQuests.onclick = () => dom.questsOverlay.classList.add('hidden');
    if (dom.btnJournal) dom.btnJournal.onclick = () => openJournal();
    if (dom.btnCloseJournal) dom.btnCloseJournal.onclick = () => closeJournal();
    if (dom.noteChip) dom.noteChip.onclick = () => openJournal();
    if (dom.btnCloseLetter) dom.btnCloseLetter.onclick = () => closeLetter();
    if (dom.btnChar) dom.btnChar.onclick = () => openChar();
    if (dom.btnCloseChar) dom.btnCloseChar.onclick = () => closeChar();
    if (dom.levelLabel) { dom.levelLabel.classList.add('tappable'); dom.levelLabel.onclick = () => openSkills(); }
    if (dom.btnCloseSkills) dom.btnCloseSkills.onclick = () => closeSkills();
    if (dom.btnCloseTrade) dom.btnCloseTrade.onclick = () => closeTrade();   // R3
    if (dom.skDash) dom.skDash.onclick = () => ability('dash');
    if (dom.skHeal) dom.skHeal.onclick = () => ability('heal');
    if (dom.skDrone) dom.skDrone.onclick = () => ability('drone');
    if (dom.btnCloseFinale) dom.btnCloseFinale.onclick = () => closeFinale();
    if (dom.letterOverlay) dom.letterOverlay.onclick = e => { if (e.target === dom.letterOverlay) closeLetter(); };
    if (dom.btnBike) dom.btnBike.onclick = () => {
      if (!state.bike) return;
      state.riding = !state.riding;
      toast(state.riding ? '🛵 Поехали! (−1 дерево за 12 сек)' : 'Спешился');
      updateHUD();
    };
    dom.btnResume.onclick = () => dom.menuOverlay.classList.add('hidden');
    if (dom.hpMeter) dom.hpMeter.onclick = () => bandageApply();   // этап2: второй шаг бинта — тап по полосе здоровья
    dom.btnSave.onclick = () => save();
    dom.btnReset.onclick = () => { dom.menuOverlay.classList.add('hidden'); resetGame(); };
    dom.btnRestart.onclick = () => { dom.overOverlay.classList.add('hidden'); resetGame(); state.over = false; };
    dom.btnSound.onclick = () => {
      sfx.on = !sfx.on;
      dom.btnSound.textContent = sfx.on ? '🔊' : '🔇';
      if (sfx.on) sfx.init();
    };

    if (!hasSave()) state.campaign = newCampaign();   // этап2: свежий запуск без сейва — новая игра всегда с пролога
    generateWorld(state.seed);
    if (state.campaign.prologue) { spawnScene0Props(); state.time = DAY_LEN + 40; }   // этап2: сцена 0 ночью
    /* Dev-режим для автотестов: ?dev=1 — много ресурсов и короткий цикл дня/ночи */
    if (/[?&]dev=1/.test(location.search)) {
      state.inv = { wood: 500, scrap: 500, elec: 200, food: 50, ammo: 200 };
      DAY_LEN = 22; NIGHT_LEN = 16; CYCLE = DAY_LEN + NIGHT_LEN;
      state.time = 12;
      devFast = true;
    }
    updateHUD();
    requestAnimationFrame(loop);

    // PWA
    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  /* Отладочный доступ (используется автотестами, не влияет на игру) */
  window.__zs = { state, player, ITEMS, Z_TYPES, addStruct, tryPlace, spawnZombie, killZombie, cam, CLASSES, QUESTS, PETS, ART,
    hitPile, regrowPiles, STORY, openNote, syncNotes, renderJournal, storyTotal, showEpilogue, closeFinale, weatherType, weatherAmt, segNow, sfx, LOOT,
    showDialog, closeDialog, tapProp, enterScene, spawnScene0Props, prologueTick, bandageArm, bandageApply,   // этап2: пролог
    SKILLS, addXp, xpNeeded, skillAdd, abOpen, ability, ABILITY, dmgMul,
    TRAITS, TRAIT_KEYS, traitAdd, traitEff, strMul, perLootMul, chaMul, intMul, chaPrice,   // этап1/2
    CAMP_PERKS, perkAdd, perkOwned, perkReqOk,   // этап1/3
    renderSkills, openSkills, closeSkills, buildCost,
    get skills() { return state.skills; },
    get drone() { return state.drone; },
    get abcd() { return state.abcd; },
    meleeDmg, shotDmg, armorReduce, xpMul, speedMul, equipItem, takeOff, renderChar,
    sellItem, sellPrice, traders, buyGood, resetSkills, openTrade, closeTrade, GOLD_CHANCE, GOLD_MAX,   // R3
    bagCap, LAZAR,   // этап1/4
    addDecal, addFlash, addCorpse, addParts,   // V: транзиент-визуал
    addBlood, addChips, materialOf, damageZombie,   // V2: кровь и щепки
    attack, addCasing,   // V3: стрельба, гильзы
    hitStopScale,   // V4: hit-stop
    grainShift, grainAlpha, zoomCurve,   // V9: кино-слой
    zoomNow, applyWorldZoom, zoomScreen, screenToWorld,   // V10: хит-zoom в матрице мира (без CSS-transform)
    inCone, flashlightOn,   // V5: фонарик
    spotAng, spotSlowFactor,   // V6: прожектор
    flick, lightSources, sunDir,   // V7: мерцание, цветной свет, тени
    get TILE() { return TILE; },
    get weather() { return weather; },
    get notes() { return state.notes; },
    get bag() { return state.bag; },
    get found() { return state.found; },
    get DAY_LEN() { return DAY_LEN; }, get CYCLE() { return CYCLE; },
    get miniMap() { return miniMap; },
    get WORLD_W() { return WORLD_W; }, get WORLD_H() { return WORLD_H; } };

  init();
})();
