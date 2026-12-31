// Crafting Hub's half in the game's web UI. Runs in Root.html, the document every game page iframe sits in, and
// reaches into the workbench page (ToolTable.html, a same-origin iframe) to show every recipe as a wall of icons, with
// the picked recipe's details, the bench and the craft queue around it. The game's list stays in the page, hidden, and
// the game keeps rebuilding it as before; the wall draws again right after each rebuild. Every craft it starts goes
// through the workbench page's own core.UnitySendEvent, exactly like a click. Talks to the plugin with
// "slmod|craftinghub|<verb>|<args>" through Exiled's Toolkit's page API (window.ExiledToolkit) and is driven by
// window.__craftinghub.
(function () {
  if (window.__craftinghub) return;

  var PREFIX = 'slmod|craftinghub|';
  var BENCH_PAGE = /ToolTable\.html/;
  var POLL_MS = 500;
  // How many polls a frame may stay out of reach, or a loaded page stay without what the hub hooks into, before it
  // is reported: both happen for a moment while a frame loads.
  var SETTLE_POLLS = 4;
  // How many times in a row the hub tries to draw on a page before it waits for new data from the game or the plugin.
  var RENDER_TRIES = 2;

  var DEFAULT_KEEP = 1;
  var MAX_KEEP = 9999;
  var MAX_AMOUNT = 999;
  var ALL_GROUPS = -1;
  var WHEEL_LINE_PX = 16;
  var TIP_DELAY_MS = 400;

  // Built from char codes so the file stays ASCII.
  var GLYPH = {
    handle: String.fromCharCode(0x2630),
    minus: String.fromCharCode(0x2212),
    times: String.fromCharCode(0xd7),
    cross: String.fromCharCode(0x2715)
  };

  // The panel's words, used until the plugin sends them in the game's language (window.__craftinghubWords) after the
  // script loads and whenever the game's language changes.
  var ENGLISH = {
    filterAll: 'All',
    filterUnlocked: 'Unlocked',
    filterNow: 'Can make',
    filterVia: 'Parts first',
    filterShort: 'Short',
    filterKept: 'Kept',
    recent: 'Recent',
    oneLess: 'One less',
    oneMore: 'One more',
    locked: 'Locked',
    canMakeNow: 'Can make now',
    clearSearch: 'Clear the search',
    search: 'Search recipes or materials',
    recipes: 'Recipes',
    outOfStamina: 'Stamina too low to craft. Rest, then press "Craft queue" to carry on.',
    keepInStock: 'Keep in stock',
    craftQueue: 'Craft queue',
    materials: 'Materials',
    noMatch: 'No recipes match "{0}".',
    noRecipes: 'No recipes match this filter.',
    allGroups: 'All groups',
    staminaCost: '{0} stamina',
    add: 'Add',
    addTip: 'Add this many crafts to the queue',
    keepTip: 'Keep {0} of this in your home. Opening any workbench queues the crafts to top it back up.',
    idle: 'Idle',
    crafting: 'Crafting',
    paused: 'Paused',
    staminaHave: 'Stamina {0}',
    dragTip: 'Drag to change the order',
    ready: 'Ready',
    removeTip: 'Remove from the queue',
    'craft.one': '{0} craft',
    craft: '{0} crafts',
    'craftMakes.one': '{0} craft, makes {1}',
    craftMakes: '{0} crafts, makes {1}',
    'order.one': '{0} order',
    order: '{0} orders',
    orderSummary: '{0}, {1}',
    workbench: 'Workbench',
    topUp: 'Top-up',
    noMaterials: 'No materials to show.',
    nothingQueued: 'Nothing queued.',
    stop: 'Stop',
    stopTip: 'Stop the queue. Nothing more is started, and the queue is kept.',
    clear: 'Clear',
    clearTip: 'Empty the queue',
    craftQueueTip: 'Craft everything in the queue, making intermediates as needed',
    unkeepTip: 'Stop keeping {0} in stock',
    queueTab: 'Queue',
    queueNeeds: 'queue needs {0}',
    queueNeedsTip: 'Stamina the queued orders take, not counting the intermediates made on the way',
    shortCount: '{0} short',
    plainTip: 'Plain, no dye',
    dyeTip: '{0}: takes {1} dye per craft, you have {2}',
    filterFavorites: 'Favorites',
    pickHint: 'Pick a recipe to see what it needs.',
    youOwn: 'You own {0}',
    favoriteTip: 'Mark as a favorite',
    unfavoriteTip: 'Take off your favorites',
    keepOff: 'Off',
    needsHead: 'Needs',
    detailsTab: 'Details',
    stillNeed: 'Still need',
    madeFirst: 'Made first',
    max: 'Max',
    maxTip: 'As many as you can make',
    craftNow: 'Craft',
    craftNowTip: 'Make this many now, making the parts first',
    addToQueue: 'Add to queue',
    iconSize: 'Icon size: {0}%',
    usesItem: 'Uses {0}',
    usesItemTip: 'Show every recipe again',
    wallQueueEmpty: 'The queue is empty. Pick a recipe and press Add to queue.'
  };

  // A dye's color as the game writes it; anything else is left to the stylesheet's grey.
  var HEX = /^#[0-9a-fA-F]{3,8}$/;

  // The plugin's order states, as the colours the wall uses for the same meaning.
  var STATE_LOOK = { ready: 'now', via: 'via', short: 'short', locked: 'short', unlisted: 'short' };

  var view = { marks: {}, queue: [], running: false, paused: false, activeId: 0, status: '', headsUp: '', totals: [], yields: {}, keep: { on: false, targets: [], byKey: {} }, takesUnits: false, dyes: {}, craftSpeed: 0, iconSize: 100 };
  // The plugin's last view as it was sent, so the same view sent again draws nothing.
  var lastViewText = '';
  var isQueueActing = false;
  // Where the problems with the queue's own clicks are reported from.
  var actProblems = {};

  // Runs fn with Exiled's Toolkit's page API: at once once its script has loaded, else when it loads, in order.
  function withToolkit(fn) {
    (window.ExiledToolkitReady = window.ExiledToolkitReady || []).push(fn);
  }

  // A message sent before the Toolkit's script has loaded goes when it loads.
  function post(message) {
    withToolkit(function (toolkit) { toolkit.send(PREFIX, message); });
  }

  // Each problem is reported once per owner (a workbench page's document, a frame, the queue's clicks), so a broken
  // hook cannot flood the log, and a page loaded afresh that breaks again is still heard about.
  function diag(owner, id, text) {
    var reported = owner.__ccReported || (owner.__ccReported = {});

    if (reported[id]) return;

    reported[id] = true;
    post('diag|' + text);
  }

  // A problem that cleared up is reported again if it comes back.
  function forget(owner, id) {
    if (owner.__ccReported) delete owner.__ccReported[id];
  }

  function pageDiag(win, id, text) {
    try {
      diag(win.document, id, text);
    } catch (e) {}
  }

  // The browser keeps this list up to date, so the poll reads it instead of searching the page.
  var frames = document.getElementsByTagName('iframe');

  function benchFrames() {
    var found = [];

    for (var i = 0; i < frames.length; i++) {
      var frame = frames.item(i);

      if (BENCH_PAGE.test(frame.src || '')) found.push(frame);
    }

    return found;
  }

  // The frame's workbench page; null while the frame still holds the empty page a new frame starts with, which already
  // counts as loaded. Throws when the browser will not let the root reach the page.
  function benchWindowOf(frame) {
    var win = frame.contentWindow;

    return win && win.document && win.location && BENCH_PAGE.test(String(win.location.href)) ? win : null;
  }

  function benchWindows() {
    var found = [];

    benchFrames().forEach(function (frame) {
      try {
        var win = benchWindowOf(frame);

        if (win) found.push(win);
      } catch (e) {}
    });

    return found;
  }

  // The page's top-level const and let values are not window properties, so they are read through its own eval.
  function pageValue(win, name) {
    try {
      return win.eval('typeof ' + name + ' !== "undefined" ? ' + name + ' : null');
    } catch (e) {
      pageDiag(win, 'read-' + name, 'cannot read ' + name + ' on the workbench page: ' + e);

      return null;
    }
  }

  function benchCore(win) {
    return pageValue(win, 'core');
  }

  // Sends what the page's own controls send, through its own core, so the game handles it exactly as theirs.
  function send(win, action, data) {
    var core = benchCore(win);

    if (core) core.UnitySendEvent(action, data);
  }

  // Tells the game a text box has focus, as the page's own search box does, so typing does not move the player.
  // The game turns the input method on only when ime is sent too, and Chinese cannot be typed without it.
  function sendFocus(win, isFocused) {
    try {
      send(win, 'SEARCH_FOCUS', { focused: isFocused, ime: isFocused });
    } catch (e) {}
  }

  // Whether the hub is on the page. A page still loading has not defined its functions yet, and the poll tries again,
  // so only a loaded page counts; the poll reports a loaded page that stays without them (noteBadShape).
  function install(win) {
    if (win.__ccInstalled) return true;

    if (win.document.readyState !== 'complete') return false;

    var core = benchCore(win);

    if (!core || typeof win.renderRecipes !== 'function' || !pageValue(win, 'NOTE_CAT_META')) return false;

    win.__ccInstalled = true;
    win.__ccUi = {
      // The colored recipe key picked on each dyeable recipe, by its plain key; absent means plain.
      colors: {},
      isOverlayShown: false,
      isOverlayPending: false,
      isOwnCraft: true,
      dragCoord: null,
      renderFailures: 0,
      recipesSig: null,
      recipeVersion: 0,
      mats: {},
      icons: null,
      tipNode: null,
      barMisses: 0
    };
    wrapRenderer(win);
    wrapSend(win, core);
    wireTips(win);
    addStyle(win.document);

    return true;
  }

  // Counted on the page's own document, so a page loaded afresh is given its own few polls.
  function noteBadShape(win) {
    var doc = win.document;

    if (doc.readyState !== 'complete') return;

    doc.__ccShapeMisses = (doc.__ccShapeMisses || 0) + 1;

    if (doc.__ccShapeMisses < SETTLE_POLLS) return;

    var core = benchCore(win);

    pageDiag(win, 'shape', 'the workbench page changed shape (core ' + !!core + ', renderRecipes ' + typeof win.renderRecipes + '), the crafting hub is off');
  }

  // The game rebuilds its own, hidden, list on every recipe message. The wall is drawn again in the
  // next frame, and the search box is never part of what is redrawn, so it keeps its text and focus.
  function wrapRenderer(win) {
    var original = win.renderRecipes;

    win.renderRecipes = function () {
      var result = original.apply(this, arguments);

      noteRecipes(win);
      renderAll();

      return result;
    };
  }

  // The game sends the same recipes again often. Only different ones count as new: what was worked out from the last
  // ones is dropped, and a hub that gave up drawing tries again.
  function noteRecipes(win) {
    var ui = win.__ccUi;
    var sig = recipesSignature(pageValue(win, 'lastRecipeData'));

    if (sig !== null && sig === ui.recipesSig) return;

    ui.recipesSig = sig;
    ui.recipeVersion += 1;
    ui.mats = {};
    ui.icons = null;
    ui.renderFailures = 0;
  }

  // The page marks its own recipe objects as it draws them (r._match); those marks are not the game's data. null when
  // the recipes cannot be written out, which counts as new every time.
  function recipesSignature(recipes) {
    try {
      return JSON.stringify(recipes, function (name, value) { return name.charAt(0) === '_' ? undefined : value; });
    } catch (e) {
      return null;
    }
  }

  // Watches what the page sends on its way to the game, which always gets it, whatever the hub makes of it.
  function wrapSend(win, core) {
    var original = core.UnitySendEvent;

    core.UnitySendEvent = function (action, data) {
      try {
        noteSend(win, action);
      } catch (e) {
        pageDiag(win, 'send', 'could not follow what the workbench page sent: ' + e);
      }

      return original.apply(this, arguments);
    };
  }

  // Whose craft starts next, the player's or the queue's.
  function noteSend(win, action) {
    if (action === 'CRAFT') win.__ccUi.isOwnCraft = !isQueueActing;
  }

  // The hub's stylesheet, put in each workbench page it draws on.
  var CSS = [
    '.cc-tip{position:fixed;z-index:100000;pointer-events:none;max-width:300px;padding:6px 10px;background:#251d14;border:1px solid rgba(220,188,120,.35);border-top:2px solid #ffc83a;border-radius:6px;color:#efe4cc;font-size:12px;line-height:1.4;box-shadow:0 6px 18px rgba(0,0,0,.55)}',
    '.cc-tipl{display:flex;justify-content:space-between;gap:16px;margin-top:3px}',
    '.cc-tipl>span{flex:none;max-width:55%;color:#b9a988}',
    '.cc-tipl>em{font-style:normal;text-align:right}',
    // The icon wall: dark and warm like the bag column, with the colour kept for what it says. Flat colours, no shadows
    // or filters, and every scrolling part kept to itself. The wall's boxes and the game's bench share one grid on the
    // bench panel: the recipes, the details over the bench, and the queue along the bottom.
    '.ui-container{--ccz:1}',
    '.combined-panel.cc-walled{display:grid;grid-template-columns:calc(704px*var(--ccz)) max(372px,calc(372px*var(--ccz)));grid-template-rows:auto minmax(0,1fr) auto;width:max-content;height:max(820px,calc(820px*var(--ccz)))!important;box-sizing:border-box;overflow:hidden;background:#17130f;border-color:#ffffff1c;box-shadow:none;color:#f4efe6;font-size:13px}',
    '.combined-panel.cc-walled .notes-section{display:none!important}',
    '.combined-panel.cc-walled .workbench-section{grid-column:2;grid-row:2;width:auto;min-width:0;padding:14px;border:0;border-left:1px solid #ffffff1c;background:#211b16}',
    '.combined-panel.cc-walled:not(.cc-wbench) .workbench-section{opacity:0;pointer-events:none}',
    '.combined-panel.cc-wbench .cc-wdet{display:none}',
    '.combined-panel.cc-walled #crafting-overlay{backdrop-filter:none}',
    '.combined-panel.cc-walled .workbench-section h2,.combined-panel.cc-walled .workbench-section .hint-text{display:none}',
    '.combined-panel.cc-walled .recent-block{display:none!important}',
    '.combined-panel.cc-walled .craft-controls{flex-wrap:wrap;margin-top:6px;padding-top:8px;gap:6px 10px}',
    '.combined-panel.cc-walled .craft-controls .btn{padding:6px 16px;background:#40372d;border-color:#ffffff1c;color:#f4efe6;box-shadow:none;transition:none}',
    '.cc-wlist::-webkit-scrollbar,.cc-wdet::-webkit-scrollbar{width:6px}',
    '.cc-wqlist::-webkit-scrollbar{height:5px}',
    '.cc-wlist::-webkit-scrollbar-thumb,.cc-wdet::-webkit-scrollbar-thumb,.cc-wqlist::-webkit-scrollbar-thumb{background:#5a4d3e;border-radius:3px}',
    '.ui-container.cc-bagcol-on .backpack-panel{display:none!important}',
    '.ui-container.cc-bagcol-on{gap:0}',
    '.ui-container.cc-bagcol-on .combined-panel{border-radius:0 14px 14px 0}',
    '.cc-bagcol{width:410px;height:calc(max(820px,820px*var(--ccz))/var(--ccz));flex:none;box-sizing:border-box;min-height:0;padding:12px 10px;background:#1b2024;border:1px solid #ffffff1c;border-right:0;border-radius:14px 0 0 14px}',
    '.cc-wroot,.cc-wrow,.cc-wside{display:contents}',
    '.cc-wroot>*{zoom:var(--ccg,1)}',
    '.cc-wall{grid-column:1;grid-row:1/3;display:flex;flex-direction:column;gap:8px;min-width:0;min-height:0;padding:10px 4px 0 12px}',
    '.cc-wcats,.cc-wfilters{display:flex;gap:4px;padding-right:8px}',
    '.cc-wfilters{flex-wrap:wrap;gap:6px}',
    '.cc-wfilters .fpx-entry{margin-left:auto}',
    '.cc-wcat{flex:1 1 auto;min-width:min-content;height:52px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:0 2px;border:0;border-bottom:2px solid #ffc933;border-radius:8px;background:#2c251e;color:#d9cfc0;font:inherit;font-size:11px;cursor:pointer}',
    '.cc-wcat img{width:20px;height:20px}',
    '.cc-wcat span{max-width:100%;max-height:26px;overflow:hidden;line-height:13px;text-align:center}',
    '.cc-wcat:hover,.cc-wchip:hover,.cc-wbtn:hover{background:#40372d}',
    '.cc-wcat.on{background:#51442f;color:#fff}',
    '.cc-wchip{border:0;border-radius:15px;height:30px;padding:0 12px;background:#2c251e;color:#d9cfc0;font:inherit;cursor:pointer}',
    '.cc-wchip b{margin-left:6px;color:#a9a196}',
    '.cc-wchip.on{background:#ffc933;color:#17110a}',
    '.cc-wchip.on b{color:#17110a}',
    '.cc-wsrow{display:flex;align-items:center;gap:12px;padding-right:8px}',
    '.cc-wsize{flex:none;display:flex;align-items:center;gap:6px}',
    '.cc-wsize input{width:110px;height:16px;margin:0;accent-color:#ffc933;cursor:pointer}',
    '.cc-wsize i{flex:none;width:9px;height:9px;box-sizing:border-box;border:2px solid #a9a196;border-radius:3px}',
    '.cc-wsize i:last-child{width:17px;height:17px;border-radius:4px}',
    '.cc-wfind{flex:1;min-width:0;display:flex;align-items:center;gap:6px;height:32px;padding:0 6px;background:#0e0b09;border:1px solid #ffffff1c;border-radius:8px}',
    '.cc-wfind input{flex:1;min-width:0;padding:0 4px;border:0;outline:none;background:transparent;color:#f4efe6;font:inherit}',
    '.cc-wx{padding:2px 6px;border:0;background:transparent;color:#a9a196;font-size:14px;cursor:pointer}',
    '.cc-wx:hover{color:#ff6b57}',
    '.cc-wbag{display:flex;align-items:center;gap:8px;margin-right:8px;padding:4px 10px;background:#51442f;border-radius:8px;font-weight:700}',
    '.cc-wlist{flex:1;min-height:0;overflow-y:auto;padding-right:4px;contain:content}',
    '.cc-wgrp{margin-bottom:8px;padding:6px 8px 8px 10px;background:#211b16;border-left:4px solid #c9a46a;border-radius:10px}',
    '.cc-wghead{display:flex;align-items:center;gap:8px;margin-bottom:6px;font-size:14px;font-weight:700}',
    '.cc-wghead img{width:20px;height:20px}',
    '.cc-wghead em{font-style:normal;font-size:12px;font-weight:400;color:#a9a196}',
    '.cc-wtiles{display:flex;flex-wrap:wrap;gap:6px}',
    '.cc-wmore{height:1px}',
    '.cc-wempty{padding:24px 8px;color:#a9a196;text-align:center}',
    // --cci is the icon size the player picked. The marks on a tile grow half as much, and never get smaller to read.
    '.cc-ic{position:relative;width:calc(54px*var(--cci,1));height:calc(54px*var(--cci,1));box-sizing:border-box;border:2px solid #5a5650;border-radius:10px;background:#0f0c0a;cursor:pointer;contain:strict}',
    '.cc-ic:hover{background:#352d25}',
    '.cc-ic.k-now{border-color:#4f8e43}',
    '.cc-ic.k-via{border-color:#a87420}',
    '.cc-ic.k-short{border-color:#8f4337}',
    '.cc-ic.sel{background:#51442f;border-color:#fff}',
    '.cc-ici{position:absolute;left:5px;top:5px;width:calc(100% - 10px);height:calc(100% - 10px);object-fit:contain}',
    '.cc-ic.k-short .cc-ici{opacity:.6}',
    '.cc-ic.k-locked .cc-ici{opacity:.35}',
    '.cc-ic b,.cc-ic u,.cc-ic i,.cc-ic em,.cc-ic::after{zoom:var(--ccm,1)}',
    '.cc-ic b{position:absolute;right:0;top:0;width:15px;border-radius:0 7px 0 7px;font-size:11px;line-height:15px;font-weight:900;text-align:center;color:#17110a}',
    '.cc-ic b:empty{display:none}',
    '.cc-ic.k-now b{background:#74d162}',
    '.cc-ic.k-via b{background:#ffb02e}',
    '.cc-ic.k-short b{background:#ff6b57}',
    '.cc-ic u{display:none;position:absolute;left:2px;top:0;font-size:12px;line-height:14px;text-decoration:none;color:#ffc933}',
    '.cc-ic.fav u{display:block}',
    '.cc-ic i{display:none;position:absolute;left:3px;top:3px;width:8px;height:8px;border-radius:4px 4px 1px 1px;background:#ffc933}',
    '.cc-ic.kept i{display:block}',
    '.cc-ic.fav.kept i{top:16px}',
    '.cc-ic.new:not(.fav):not(.kept)::after{content:"NEW";position:absolute;left:1px;top:1px;padding:0 3px;border-radius:5px;background:#ffc933;color:#17110a;font-size:9px;font-weight:700;line-height:12px}',
    '.cc-ic em{position:absolute;right:1px;bottom:1px;max-width:calc(100% - 2px);box-sizing:border-box;padding:0 3px;border-radius:5px;background:#14161a;color:#fff;font-style:normal;font-size:11px;font-weight:700;line-height:14px;white-space:nowrap;overflow:hidden}',
    '.cc-ic em:empty{display:none}',
    '.cc-ic em.low{color:#ffc933}',
    '.cc-ic em.long{max-width:100%;padding:1px 1px 2px;font-size:9px;line-height:11px;letter-spacing:-.5px;text-align:right;white-space:normal}',
    // The smallest icons have less room for the count and the NEW badge.
    '.cc-small .cc-ic em:not(.long){padding:0 2px;font-size:9px;letter-spacing:-.5px}',
    '.cc-small .cc-ic.new:not(.fav):not(.kept)::after{padding:0 2px;font-size:8px;letter-spacing:-.5px}',
    '.cc-wtabs{grid-column:2;grid-row:1;display:flex;border-left:1px solid #ffffff1c;background:#17130f}',
    '.cc-wtab{flex:1;height:36px;border:0;border-bottom:2px solid transparent;background:transparent;color:#a9a196;font:inherit;font-weight:700;cursor:pointer}',
    '.cc-wtab:hover{color:#f4efe6}',
    '.cc-wtab b{margin-left:6px;padding:0 6px;border-radius:8px;background:#ff6b57;color:#17110a;font-size:11px}',
    '.cc-wtab b:empty{display:none}',
    '.cc-wtab.on{border-color:#ffc933;background:#2c251e;color:#f4efe6}',
    '.cc-wdet{grid-column:2;grid-row:2;min-height:0;border-left:1px solid #ffffff1c;background:#2c251e;display:flex;flex-direction:column;gap:7px;padding:12px 14px 0;overflow-y:auto;contain:content}',
    '.cc-whint{margin:auto;padding:20px 6px;color:#a9a196;text-align:center}',
    '.cc-wdtop{display:flex;align-items:flex-start;gap:12px}',
    '.cc-wplate{position:relative;width:calc(76px*var(--ccp,1));height:calc(76px*var(--ccp,1));flex:none;background:#0f0c0a;border-radius:14px}',
    '.cc-wplate img{position:absolute;left:8px;top:8px;width:calc(100% - 16px);height:calc(100% - 16px);object-fit:contain}',
    '.cc-wplate em{position:absolute;right:3px;bottom:3px;padding:0 4px;border-radius:5px;background:#14161a;color:#fff;font-style:normal;font-size:12px;font-weight:700}',
    '.cc-wdname{font-size:16px;font-weight:700;line-height:1.2}',
    '.cc-wst{display:inline-block;margin-top:5px;padding:2px 10px;border-radius:10px;background:#7f858d;color:#17110a;font-size:12px;font-weight:700}',
    '.cc-wst.k-now{background:#74d162}',
    '.cc-wst.k-via{background:#ffb02e}',
    '.cc-wst.k-short{background:#ff6b57}',
    '.cc-wown{margin-top:3px;color:#a9a196}',
    '.cc-wfav{margin-left:auto;padding:0;border:0;background:transparent;color:#6b6258;font-size:22px;line-height:1;cursor:pointer}',
    '.cc-wfav.on,.cc-wfav:hover{color:#ffc933}',
    '.cc-wh{margin-top:3px;font-weight:700;color:#d9cfc0}',
    '.cc-wln{display:flex;align-items:center;gap:8px}',
    '.cc-wln img{width:calc(26px*var(--cci,1));height:calc(26px*var(--cci,1));flex:none;object-fit:contain}',
    '.cc-wln span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.cc-wln b.ok{color:#74d162}',
    '.cc-wln b.no{color:#ff6b57}',
    '.cc-wln small{margin-left:-7px;color:#a9a196}',
    '.cc-whow{padding-left:calc(26px*var(--cci,1) + 8px);color:#a9a196;font-size:12px}',
    '.cc-wdyes{display:flex;flex-wrap:wrap;gap:9px}',
    '.cc-wdye{position:relative;width:24px;height:24px;padding:0;border:2px solid #0f0c0a;border-radius:12px;background:#d8cbb4;cursor:pointer}',
    '.cc-wdye.on{border-color:#ffc933}',
    '.cc-wdye.out{opacity:.45}',
    '.cc-wdye em{position:absolute;right:-7px;bottom:-7px;padding:0 3px;border-radius:4px;background:#14161a;color:#fff;font-style:normal;font-size:9px;line-height:12px}',
    '.cc-wkeep,.cc-wstep{display:flex;align-items:center;gap:6px}',
    '.cc-wkeep{padding:4px 4px 4px 10px;border-radius:8px;background:#1b1612}',
    '.cc-wkeep>span:nth-child(2){flex:1}',
    '.cc-wkeep i{width:10px;height:10px;border-radius:5px 5px 1px 1px;background:#ffc933}',
    '.cc-wbtn{min-width:28px;height:28px;padding:0 8px;border:0;border-radius:8px;background:#40372d;color:#f4efe6;font:inherit;font-weight:700;cursor:pointer}',
    '.cc-wbtn:hover{background:#5a4d3e}',
    '.cc-wval{min-width:30px;text-align:center;font-weight:700}',
    '.cc-wbuy{position:sticky;bottom:0;display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:auto;padding:8px 0 10px;background:#2c251e}',
    '.cc-wgo{flex:1;height:38px;padding:0 10px;border:0;border-radius:9px;background:#ffc933;color:#17110a;font:inherit;font-size:14px;font-weight:700;white-space:nowrap;cursor:pointer}',
    '.cc-wgo:hover{background:#ffd968}',
    '.cc-wbuy .cc-wgo{flex-basis:40%}',
    '.cc-wgo.add{background:#40372d;color:#f4efe6}',
    '.cc-wgo.add:hover{background:#5a4d3e}',
    '.cc-wgo[disabled],.cc-wbtn[disabled]{opacity:.4;cursor:default}',
    '.cc-wqueue{grid-column:1/3;grid-row:3;display:flex;flex-direction:column;gap:6px;height:112px;box-sizing:border-box;padding:8px 12px;border-top:1px solid #ffffff1c;background:#14100d}',
    '.cc-wqhead{display:flex;align-items:center;gap:10px;font-weight:700}',
    '.cc-wqnote{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:400;color:#a9a196}',
    '.cc-wqnote.bad,.cc-wsta.bad{color:#ff8a78}',
    '.cc-wsta{display:flex;gap:10px;color:#ffd23f}',
    '.cc-wpill{padding:2px 10px;border-radius:10px;background:#40372d;font-size:12px}',
    '.cc-wpill.running{background:#74d162;color:#17110a}',
    '.cc-wpill.paused{background:#ffb02e;color:#17110a}',
    '.cc-wqlist{flex:1;min-height:0;display:flex;gap:8px;overflow-x:auto;contain:content}',
    '.cc-wqrow{position:relative;overflow:hidden;flex:none;width:276px;display:flex;align-items:center;gap:6px;padding:0 6px;box-sizing:border-box;background:#2c251e;border:2px solid transparent;border-radius:10px}',
    '.cc-wqrow.active{border-color:#74d162}',
    '.cc-wqrow.short{border-color:#8f4337}',
    '.cc-wqrow.drag{opacity:.6}',
    '.cc-wqrow.drop{border-color:#ffc933}',
    '.cc-wqrow .cc-wstep{gap:1px}',
    '.cc-wqrow .cc-wbtn{min-width:22px;height:24px;padding:0}',
    '.cc-wqrow .cc-wval{min-width:24px}',
    '.cc-wqh{color:#a9a196;font-size:14px;cursor:grab}',
    '.cc-wqrow img{width:34px;height:34px;flex:none;object-fit:contain}',
    '.cc-wqmain{flex:1;min-width:0}',
    '.cc-wqname,.cc-wqsub,.cc-wqst{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.cc-wqname{font-weight:700}',
    '.cc-wqsub{color:#a9a196;font-size:11px}',
    '.cc-wqsum{font-weight:400;color:#d9cfc0;white-space:nowrap}',
    '.cc-wqtag{margin-right:4px;padding:0 4px;border-radius:4px;background:#ffc933;color:#17110a;font-weight:700}',
    '.cc-wqbar{position:absolute;left:0;right:0;bottom:0;height:3px;background:#0f0c0a}',
    '.cc-wqbar i{display:block;height:100%;background:#74d162;transform:scaleX(0);transform-origin:left}',
    '.cc-wqst{font-size:11px;line-height:14px}',
    '.cc-wqst.now{color:#74d162}',
    '.cc-wqst.via{color:#ffb02e}',
    '.cc-wqst.short{color:#ff8a78}',
    '.cc-wqempty{margin:auto;color:#a9a196}',
    '.cc-wqact{display:flex;gap:6px}',
    '.cc-wqact .cc-wgo,.cc-wqact .cc-wbtn{flex:none;height:28px;padding:0 14px}'
  ].join('');

  function addStyle(doc) {
    withToolkit(function (toolkit) { toolkit.addStyle(doc, 'cc-style', CSS); });
  }

  function el(doc, tag, className, text) {
    var node = doc.createElement(tag);

    if (className) node.className = className;
    if (text != null) node.textContent = text;

    return node;
  }

  function button(doc, className, text, title, onClick, isDisabled) {
    var node = el(doc, 'button', className, text);
    node.type = 'button';
    tip(node, title);
    node.disabled = !!isDisabled;
    node.addEventListener('click', function (e) {
      e.stopPropagation();
      onClick();
    });

    return node;
  }

  // ---------------------------------------------------------------- tooltips

  // What a part of the hub does, shown on hover. The game's web view draws no title tooltips, so the text sits in
  // data-slip-tip: Info Pack draws its own tooltip for it when it is installed (a material, tagged with its name too,
  // gets the full item tooltip), and the hub draws a plain one of its own when it is not.
  function tip(node, text) {
    if (text) node.setAttribute('data-slip-tip', text);

    return node;
  }

  // An item: its name as the tip, and the name again for Info Pack to find the item by.
  function itemTip(node, name) {
    tip(node, name);
    if (name) node.setAttribute('data-slip-name', name);

    return node;
  }

  // What each furniture recipe's item does once placed, by recipe key: { item: <item id>, lines: [[label, value]] }.
  var furniture = {};

  // The recipe's name, and for furniture the item's id, so Info Pack shows its full item tooltip.
  function recipeTip(node, key, name) {
    var piece = furniture[key];

    tip(node, name);
    if (piece) node.setAttribute('data-slip-item', String(piece.item));
    else node.removeAttribute('data-slip-item');
  }

  function setFurniture(next) {
    furniture = next || {};
    benchWindows().forEach(function (win) {
      Array.prototype.forEach.call(win.document.querySelectorAll('.cc-ic'), function (node) {
        recipeTip(node, node.getAttribute('data-key'), node.getAttribute('data-slip-tip'));
      });
    });
  }

  // The name on top and a line for each thing the furniture does.
  function drawTip(box, target) {
    var doc = box.ownerDocument;
    var name = target.getAttribute('data-slip-tip');
    var piece = target.hasAttribute('data-slip-item') ? furniture[target.getAttribute('data-key')] : null;

    box.textContent = piece ? '' : name;
    if (!piece) return;

    box.appendChild(el(doc, 'b', null, name));
    piece.lines.forEach(function (line) {
      var row = box.appendChild(el(doc, 'div', 'cc-tipl'));

      row.appendChild(el(doc, 'span', null, line[0]));
      row.appendChild(el(doc, 'em', null, line[1]));
    });
  }

  function tipOf(node) {
    for (var element = node; element && element.getAttribute; element = element.parentElement) {
      if (element.hasAttribute('data-slip-tip')) return element;
    }

    return null;
  }

  // Asked at each hover, since Info Pack may load after the hub.
  function hasInfoPackTips() {
    var api = window.__slinfopack;

    return !!(api && api.tags && api.tags.indexOf('tip') >= 0);
  }

  function wireTips(win) {
    var doc = win.document;

    doc.addEventListener('mouseover', function (e) { hoverTip(win, e); }, true);
    doc.addEventListener('mousedown', function () { hideTip(win); }, true);
    doc.addEventListener('mouseout', function (e) { if (!e.relatedTarget) hideTip(win); }, true);
  }

  // Shown after a short wait on the same part; a part left, pressed or redrawn away before then shows nothing.
  function hoverTip(win, e) {
    var ui = win.__ccUi;
    var target = tipOf(e.target);

    if (target === ui.tipNode) return;

    hideTip(win);
    ui.tipNode = target;

    if (!target || hasInfoPackTips()) return;

    var x = e.clientX;
    var y = e.clientY;

    setTimeout(function () {
      if (ui.tipNode === target && win.document.contains(target)) showTip(win, target, x, y);
    }, TIP_DELAY_MS);
  }

  // Drawn at the size of the column its part is in. It is placed in screen pixels, then written in its own: the zoom
  // the page sets on its body to fit the window and the tip's own zoom both scale its left and top.
  function showTip(win, target, x, y) {
    var doc = win.document;
    var box = doc.getElementById('cc-tip');
    var zoom = uiZoom(target) * wallGrow(win, target);
    var scale = pageZoom(doc) * zoom;

    if (!box) {
      box = el(doc, 'div', 'cc-tip');
      box.id = 'cc-tip';
      doc.body.appendChild(box);
    }

    drawTip(box, target);
    box.style.zoom = zoom === 1 ? '' : String(zoom);
    box.style.display = '';
    placeTip(box, x + 14, y + 18, scale);

    // Kept inside the page: flipped to the other side of the pointer where it would run off.
    var width = (box.offsetWidth || 0) * scale;
    var height = (box.offsetHeight || 0) * scale;
    var left = x + 14;
    var top = y + 18;

    if (win.innerWidth && left + width > win.innerWidth) left = Math.max(0, x - 10 - width);
    if (win.innerHeight && top + height > win.innerHeight) top = Math.max(0, y - 10 - height);

    placeTip(box, left, top, scale);
  }

  function placeTip(box, left, top, scale) {
    box.style.left = Math.round(left / scale) + 'px';
    box.style.top = Math.round(top / scale) + 'px';
  }

  function hideTip(win) {
    var box = win.document.getElementById('cc-tip');

    win.__ccUi.tipNode = null;

    if (box) box.style.display = 'none';
  }

  function picture(doc, src, className) {
    if (!src) return el(doc, 'span', className);

    var node = el(doc, 'img', className);
    node.src = src;
    node.alt = '';
    node.onerror = function () { node.style.visibility = 'hidden'; };

    return node;
  }

  // Changes the page only where it differs, so a redraw of the same thing costs the page nothing.
  function setText(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }

  function setClass(node, className) {
    if (node.className !== className) node.className = className;
  }

  // Fills a part of the hub again only when what it shows has changed. inputs is everything fill reads that can change
  // under it; the key is kept on the box itself, so a box built afresh is always filled.
  function redraw(box, inputs, fill) {
    // A word of the current language goes in the key, so a language change draws everything again.
    var key = say('recipes') + JSON.stringify(inputs);

    if (!box || box.__ccKey === key) return;

    fill();
    box.__ccKey = key;
  }

  function hasOwn(map, key) {
    return !!map && Object.prototype.hasOwnProperty.call(map, key);
  }

  function lower(text) {
    return String(text || '').toLowerCase();
  }

  function clamp(value, low, high) {
    return Math.max(low, Math.min(high, value));
  }

  function words() {
    return window.__craftinghubWords || ENGLISH;
  }

  // say('youOwn', 3) fills {0} with 3; a key the plugin's words lack falls back to English.
  function say(key) {
    var args = arguments;
    var table = words();

    // A count (PageCounts) takes the line for its number, which goes first.
    if (table[key + '.one'] !== undefined && window.ExiledText) {
      return window.ExiledText.countNamed.apply(null, [table, key, Number(args[1])].concat(Array.prototype.slice.call(args, 2)));
    }

    var text = table[key] || ENGLISH[key] || key;

    return text.replace(/\{(\d)\}/g, function (all, index) { return String(args[Number(index) + 1]); });
  }

  // The plugin's lines use the multiplication sign; the page shows a plain x.
  function plain(text) {
    return String(text || '').split(GLYPH.times).join('x');
  }

  function keptFor(key) {
    return hasOwn(view.keep && view.keep.byKey, key) ? view.keep.byKey[key] : 0;
  }

  function yieldOf(key) {
    return hasOwn(view.yields, key) ? view.yields[key] : 1;
  }

  // The plugin's reading of the player's stamina: have, out, and cost, the stamina one craft takes by recipe key. null
  // when the plugin could not read it, and then nothing about stamina is shown.
  function staminaOf() {
    var stamina = view.stamina;

    return stamina && typeof stamina === 'object' ? stamina : null;
  }

  function staminaCosts() {
    var stamina = staminaOf();

    return stamina && stamina.cost && typeof stamina.cost === 'object' ? stamina.cost : null;
  }

  function staminaCost(key) {
    var costs = staminaCosts();
    var cost = hasOwn(costs, key) ? costs[key] : null;

    return typeof cost === 'number' ? cost : null;
  }

  // The recipes the page last drew its list from, as the game sent them.
  function recipesOf(win) {
    var recipes = pageValue(win, 'lastRecipeData');

    return (recipes || []).filter(function (r) { return r && r.recipeKey; });
  }

  // Read once per recipe for as long as the game keeps sending the same recipes.
  function materialsOf(win, r) {
    var cache = win.__ccUi.mats;

    if (!hasOwn(cache, r.recipeKey)) cache[r.recipeKey] = parseMaterials(r);

    return cache[r.recipeKey];
  }

  // What the page itself reads from each recipe (getMaterials): per material its icon, name, need and have for one
  // craft, hasEnough, and sub, the key of the recipe that makes it.
  function parseMaterials(r) {
    // The page now joins a recipe's fixed list (materialsJson, which holds no counts) with the counts it sends apart,
    // into _mats; only that joined list has have and hasEnough.
    if (Array.isArray(r._mats)) return r._mats;

    try {
      var mats = r.materialsJson ? JSON.parse(r.materialsJson) : [];

      return Array.isArray(mats) ? mats : [];
    } catch (e) {
      return [];
    }
  }

  // The game's canCraft only counts stacks no bigger than what is still needed, so one big stack reads as missing. With
  // Stacking loaded the bench's fill takes part of a stack, so the materials owned are enough on their own.
  function kindOf(r, mats) {
    if (r.craftLocked) return 'locked';

    if (r.canCraft || view.takesUnits && ownsEveryMaterial(mats)) return 'now';

    if (hasOwn(view.marks, r.recipeKey)) return 'via';

    return 'short';
  }

  function ownsEveryMaterial(mats) {
    return mats.length > 0 && mats.every(function (m) { return (m.have || 0) >= (m.need || 0); });
  }

  // Grouped as the page groups them (noteCatOf): categories 1 to 8, anything else in 0 ("other").
  function groupOf(r) {
    return r.noteCategory >= 1 && r.noteCategory <= 8 ? r.noteCategory : 0;
  }

  // As the page's own search (matchRecipe): a hit on the name or a dye colour lists no materials, a hit on materials
  // lists the names that matched, and a miss is null.
  function searchHits(r, mats, query) {
    if (!query) return [];

    if (lower(r.name).indexOf(query) >= 0 || lower(r.dyeSearchText).indexOf(query) >= 0) return [];

    var hits = mats.filter(function (m) { return lower(m.name).indexOf(query) >= 0; }).map(function (m) { return m.name; });

    return hits.length ? hits : null;
  }

  function entriesOf(win, query) {
    return recipesOf(win).map(function (r) {
      var mats = materialsOf(win, r);

      return { recipe: r, kind: kindOf(r, mats), group: groupOf(r), mats: mats, hits: searchHits(r, mats, query) };
    });
  }

  function lockedLast(entries) {
    var open = entries.filter(function (entry) { return entry.kind !== 'locked'; });
    var locked = entries.filter(function (entry) { return entry.kind === 'locked'; });

    return open.concat(locked);
  }

  function groupName(win, meta) {
    try {
      if (typeof win.noteCatDisplayName === 'function') return win.noteCatDisplayName(meta);
    } catch (e) {}

    return meta.name;
  }

  // ---------------------------------------------------------------- UI size

  // Exiled's Toolkit draws the panels a mod hands it at the player's UI size; one handed before its scripts run waits.
  function uiSize(node, options) {
    var sized = Object.assign({ mod: 'CraftingHub' }, options);

    withToolkit(function (toolkit) { toolkit.size(node, sized); });
  }

  // The zoom the Toolkit draws a node at, from the panels it sits in; 1 without the Toolkit.
  function uiZoom(node) {
    var toolkit = window.ExiledUi;
    if (!toolkit || typeof toolkit.zoomAt !== 'function') return 1;
    try { return Number(toolkit.zoomAt(node)) || 1; } catch (e) { return 1; }
  }

  // How much bigger the icon wall is drawn next to a tall bag; 1 for anything outside the wall.
  function wallGrow(win, node) {
    var wall = win.__ccWall;

    return wall && wall.root.contains(node) ? wall.grow : 1;
  }

  // The zoom the workbench page sets on its body when its panels are too big for the window.
  function pageZoom(doc) {
    var zoom = Number(doc.body && doc.body.style.zoom);

    return zoom > 0 ? zoom : 1;
  }

  // Drawn at the player's UI size as far as the whole workbench still fits the window at the page's own size, so the
  // game never draws its own panels smaller for the hub. The page fits itself to the window again after each new zoom,
  // or after the drop when one comes during a drag.
  function sizeColumn(win, column, container) {
    uiSize(column, {
      fit: container,
      pageFits: true,
      onZoom: function () {
        win.__ccLayout = null;
        refit(win);
      }
    });
  }

  // ---------------------------------------------------------------- layout

  // The game's furniture plan button (ToolTable_FurniturePlan.js) sits in the head of the recipe notes the hub hides,
  // and it is the only way to open the plan, so it moves to the end of the wall's filters. The game keeps a reference
  // to the button, so its label, count and click keep working wherever it is.
  function takePlanButton(doc, row) {
    var planButton = doc.querySelector('.fpx-entry');

    if (planButton && planButton.parentElement !== row) row.appendChild(planButton);
  }

  // Back before the notes' search button, where the game puts it, so it is never thrown away with the wall.
  function returnPlanButton(doc) {
    var planButton = doc.querySelector('.fpx-entry');
    var head = doc.querySelector('.notes-head');

    if (planButton && head && planButton.parentElement !== head) head.insertBefore(planButton, doc.getElementById('notes-search-btn'));
  }

  function isGameDragging(win) {
    var ui = win.__ccUi;

    if (!ui.dragCoord) ui.dragCoord = pageValue(win, 'dragCoord');

    try {
      return !!(ui.dragCoord && ui.dragCoord.isDragging());
    } catch (e) {
      return false;
    }
  }

  // The game's craft progress and its result are drawn over the bench, so the bench comes up when they do, for a craft
  // the player started; the queue's crafts leave the side as it is. Only their coming up counts: a player who goes back
  // to the details meanwhile stays there. During a drag the switch waits for the drop, and is dropped if the overlay has gone.
  function followCraftOverlay(win) {
    var ui = win.__ccUi;
    var overlay = win.document.getElementById('crafting-overlay');
    var isShown = !!overlay && overlay.style.display === 'flex';

    if (isShown && !ui.isOverlayShown) ui.isOverlayPending = ui.isOwnCraft;
    if (!isShown) ui.isOverlayPending = false;

    ui.isOverlayShown = isShown;

    var wall = win.__ccWall;

    if (!wall) return;

    // Back to what was shown before, once the result is closed.
    if (!isShown && wall.isSideLent) showSide(win, wall, 'details');

    if (!ui.isOverlayPending || isGameDragging(win)) return;

    var isLent = wall.side !== 'bench';

    ui.isOverlayPending = false;
    showSide(win, wall, 'bench');
    wall.isSideLent = isLent;
  }

  // The page zooms itself to fit the window from the size of its panels. The wall changes that size when it is added,
  // so the page is asked to fit again then, and only then. Never during a drag, which works out where it is from the zoom
  // it started with; the poll fits the page once the item is dropped.
  function refit(win) {
    var doc = win.document;
    var panel = doc.querySelector('.combined-panel');
    var bag = doc.querySelector('.backpack-panel');
    var layout = (panel ? panel.className : '') + '|' + (bag ? bag.className : '');

    if (layout === win.__ccLayout || isGameDragging(win)) return;

    win.__ccLayout = layout;

    try {
      if (typeof win.applyViewportFit === 'function') win.applyViewportFit();
    } catch (e) {
      pageDiag(win, 'fit', 'could not fit the workbench page to the window: ' + e);
    }
  }

  // ---------------------------------------------------------------- recipes and orders

  // The colors the plugin found for a dyeable recipe, each with the key of its colored recipe.
  function dyesOf(plainKey) {
    var dyes = hasOwn(view.dyes, plainKey) ? view.dyes[plainKey] : null;

    return Array.isArray(dyes) ? dyes.filter(function (d) { return d && d.key; }) : [];
  }

  // The recipe the details add, keep and lay on the bench: the color picked there, or the plain recipe. A pick whose
  // color the bench no longer offers falls back to plain.
  function colorKeyFor(win, plainKey) {
    var picked = win.__ccUi.colors[plainKey];
    var isOffered = dyesOf(plainKey).some(function (d) { return d.key === picked; });

    return picked && isOffered ? picked : plainKey;
  }

  // Lays the recipe on the bench, as a click on the game's row does. Never while a queue run holds the bench: a recipe
  // laid between the queue's own pick and its craft would be crafted in its place.
  function pickRecipe(win, key, isLocked) {
    if (isLocked || view.running) return;

    send(win, 'RECIPE_CLICK', { recipeKey: key });
  }

  function setDisplay(node, isShown) {
    var display = isShown ? '' : 'none';

    if (node && node.style.display !== display) node.style.display = display;
  }

  // The stamina the queued orders take: each order's crafts at its recipe's cost. Intermediates the run makes on the way
  // are not orders and are not counted. null when no queued recipe has a known cost.
  function queueStamina() {
    var total = 0;
    var isKnown = false;

    view.queue.forEach(function (order) {
      var cost = staminaCost(order.key);

      if (cost === null) return;

      total += cost * order.crafts;
      isKnown = true;
    });

    return isKnown ? total : null;
  }

  // Pictures for the queue and the details, from the recipe data the page already holds: a recipe's icon by its key, and an
  // item's icon by its name, since the totals name items rather than recipes. Gathered once per set of recipes.
  function iconsOf(win) {
    var ui = win.__ccUi;

    if (!ui.icons) ui.icons = gatherIcons(win);

    return ui.icons;
  }

  function gatherIcons(win) {
    var icons = { byKey: {}, byName: {} };

    recipesOf(win).forEach(function (r) {
      if (r.icon) icons.byKey[r.recipeKey] = r.icon;
      if (r.icon && !icons.byName[r.name]) icons.byName[r.name] = r.icon;
      materialsOf(win, r).forEach(function (m) {
        if (m.icon && !icons.byName[m.name]) icons.byName[m.name] = m.icon;
      });
    });

    return icons;
  }

  function craftsLine(order) {
    var each = yieldOf(order.key);

    return each > 1 ? say('craftMakes', order.crafts, order.crafts * each) : say('craft', order.crafts);
  }

  // Keeps the bar on the running order in step with the bench's craft bar, which is out of sight behind the details.
  function mirrorProgress(win) {
    var wall = win.__ccWall;
    var game = win.document.getElementById('craft-progress');

    if (!wall || !wall.progress || !view.running) return;

    var transform = game && game.style.transform || 'scaleX(0)';

    if (wall.progress.style.transform !== transform) wall.progress.style.transform = transform;
  }

  // A craft the plugin sees under way that the page has not started its own bar for, or started at no speed, as can
  // happen to the first craft on a bench that has only just opened. After two polls in a row the page's own bar is
  // started with the game's speed, from roughly where the craft has got to, and what the page held is reported once.
  function resumeCraftBar(win) {
    var ui = win.__ccUi;
    var speed = Number(view.craftSpeed);
    var result = win.document.getElementById('crafting-result-box');

    if (!view.running || !isFinite(speed) || speed <= 0 || (result && result.style.display === 'block')) {
      ui.barMisses = 0;

      return;
    }

    var isCrafting = pageValue(win, 'lastCraftingState');
    var pageSpeed = pageValue(win, 'currentCraftSpeed');
    var animation = pageValue(win, 'craftAnimationId');

    if (typeof isCrafting !== 'boolean') return;

    if (isCrafting && pageSpeed > 0 && animation) {
      ui.barMisses = 0;

      return;
    }

    ui.barMisses += 1;

    if (ui.barMisses === 1) ui.barMissSince = Date.now();

    if (ui.barMisses < 2) return;

    var progress = Math.min(0.95, Math.max(0, (Date.now() - ui.barMissSince) / 1000 * speed));

    ui.barMisses = 0;
    pageDiag(win, 'bar', 'started the game\'s craft bar for a craft the page missed: crafting ' + isCrafting + ', speed ' + pageSpeed + ', animating ' + !!animation + ', game speed ' + speed);

    try {
      win.eval('currentCraftSpeed = ' + speed + '; if (!lastCraftingState) { lastCraftingState = true; document.getElementById("crafting-overlay").style.display = "flex"; } if (currentProgress < ' + progress.toFixed(3) + ') currentProgress = ' + progress.toFixed(3) + '; if (!craftAnimationId) { lastFrameTime = performance.now(); startCraftAnimation(); }');
    } catch (e) {
      pageDiag(win, 'bar-start', 'cannot start the game\'s craft bar: ' + e);
    }
  }

  // ---------------------------------------------------------------- the icon wall

  // Every recipe as a small tile grouped by category, the picked recipe's details beside them with the bench on a tab,
  // and the queue along the bottom. The game's recipe list stays in the page, hidden and still fed, so the page's own
  // screen shows if the wall cannot be drawn.
  // Drawing waits for the next animation frame, so any number of changes in one frame draw once, and each part is
  // drawn again only when what it shows changed. A tile is made once per recipe and kept; a change rewrites only what
  // differs on it. Clicks, typing and drags are heard once on the wall's root.
  var WALL_ROOT = 'cc-wroot';
  var WALL_FIRST = 40;
  var WALL_MORE = 40;
  var BAG_HOST = 'cc-bagcol';
  var WALL_FILTERS = [
    { id: 'all', label: 'filterAll' },
    { id: 'can', label: 'filterNow' },
    { id: 'fav', label: 'filterFavorites' },
    { id: 'kept', label: 'filterKept' },
    { id: 'unlocked', label: 'filterUnlocked' }
  ];
  // Each category's colour, by the game's category id (NOTE_CAT_META); 0 is "other".
  var GROUP_COLORS = { 0: '#b3a99b', 1: '#e0ad5b', 2: '#69b7f5', 3: '#ff8a4f', 4: '#74d162', 5: '#ffd23f', 6: '#f0668a', 7: '#b18cff', 8: '#4fd0b8' };
  // The Recent group's clock, drawn as the game draws its category icons, and its colour.
  var RECENT_ICON = '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>';
  var RECENT_COLOR = '#f2ece2';
  // The icon size slider, in percent; IconSizes in the plugin has the same limits.
  var ICONS_MIN = 75;
  var ICONS_MAX = 200;
  var ICONS_STEP = 5;
  var STATE_MARK = { now: String.fromCharCode(0x2713), via: '+', short: GLYPH.cross, locked: '' };
  var STAR = String.fromCharCode(0x2605);
  // The pages showing the wall, so the one listener on the root page for the bag column reaches each of them.
  var walls = [];

  function renderWall(win) {
    try {
      // The game can rebuild its page under the wall; the wall is then put up again from scratch.
      if (win.__ccWall && !win.__ccWall.root.isConnected) leaveWall(win);
      if (!win.__ccWall) enterWall(win);

      takePlanButton(win.document, win.__ccWall.filterRow);
      scheduleWall(win);
    } catch (e) {
      win.__ccUi.renderFailures += 1;
      leaveWall(win);
      throw e;
    }
  }

  function enterWall(win) {
    var doc = win.document;
    var panel = doc.querySelector('.combined-panel');

    if (!panel || !doc.querySelector('.workbench-section')) throw new Error('the workbench page has no bench panel');

    var wall = {
      win: win,
      root: null,
      column: null,
      list: null,
      side: 'details',
      progress: null,
      tiles: {},
      sections: {},
      recentTiles: {},
      cats: {},
      chips: {},
      observer: null,
      limit: WALL_FIRST,
      frame: 0,
      isDirty: false,
      isPressed: false,
      needsFit: false,
      zoom: 1,
      grow: 1,
      sizer: null,
      sizeBox: null,
      sizeDrawn: 0,
      sizeSent: 0,
      isBagHidden: false,
      filter: 'all',
      group: ALL_GROUPS,
      query: '',
      pick: '',
      pickDrawn: '',
      amount: 1,
      bagPick: 0,
      bagName: '',
      bag: { api: null, handle: null, host: null, mount: null, refusedBy: null, needKey: '' },
      drag: null,
      draws: 0,
      removers: []
    };

    win.__ccWall = wall;
    wall.root = buildWall(win, wall);
    panel.classList.add('cc-walled');
    panel.appendChild(wall.root);
    wireWall(win, wall);
    watchMarker(win, wall);
    uiSize(wall.root, {
      fit: doc.querySelector('.ui-container') || panel,
      pageFits: true,
      onZoom: function (zoom) { sizeWall(win, zoom); }
    });
    joinWalls(win);
    watchBagSize(win, wall);
    // A page loaded afresh starts with nothing picked, so the plugin drops a pick left from the page before.
    post('pick||1');
    fitWall(win, wall);
  }

  // The Toolkit has a new size for the wall.
  function sizeWall(win, zoom) {
    var wall = win.__ccWall;

    if (!wall) return;

    wall.zoom = zoom;
    fitWall(win, wall);
  }

  // The panel's grid grows with the wall. The bench keeps the game's size, which its drags count on.
  // The page draws everything smaller when the game's bag panel is taller than the window, which a big bag is. With
  // that panel next to it, the wall grows as tall as the bag, or as wide as the window allows, so its tiles stay big.
  // The size of the wall at 1 is 1076 by 820 (its grid above); 24 is the page's margin and its gap to the bag.
  function growWall(win, wall) {
    var container = win.document.querySelector('.ui-container');
    var bag = win.document.querySelector('.backpack-panel');

    if (!container) return;

    // The bag panel is stretched to the wall's height, so the wall goes back to its normal size before it is measured.
    container.style.setProperty('--ccz', String(wall.zoom));

    var bagHeight = bag && !container.classList.contains('cc-bagcol-on') ? bag.offsetHeight : 0;
    var room = (win.innerWidth - 48) / (win.innerHeight - 48) * bagHeight - (bag ? bag.offsetWidth : 0) - 24;
    var grow = Math.min(bagHeight / (820 * wall.zoom), room / (1076 * wall.zoom));

    wall.grow = grow > 1 ? Math.floor(grow * 100) / 100 : 1;
    container.style.setProperty('--ccz', String(wall.zoom * wall.grow));
    container.style.setProperty('--ccg', String(wall.grow));
  }

  // Fits the wall again when the bag's grid changes size, say when a bigger bag is put on. The first call only gives
  // the size the wall was just fitted to.
  function watchBagSize(win, wall) {
    var grid = win.document.getElementById('backpack-grid');
    var last = '';

    if (!grid || typeof win.ResizeObserver !== 'function') return;

    var observer = new win.ResizeObserver(function () {
      var size = grid.offsetWidth + 'x' + grid.offsetHeight;

      if (size === last || wall.isBagHidden) return;
      if (last) {
        wall.needsFit = true;
        scheduleWall(win);
      }

      last = size;
    });

    observer.observe(grid);
    wall.removers.push(function () { observer.disconnect(); });
  }

  // Takes the wall off whole and leaves the page as the game drew it. Safe to call on a page that is going away.
  function leaveWall(win) {
    var wall = win.__ccWall;

    if (!wall) return;

    var doc = win.document;
    var panel = doc.querySelector('.combined-panel');
    var container = doc.querySelector('.ui-container');
    var input = doc.getElementById('cc-wsearch');

    // Blurred while its listener is still on, so the game hears that typing is over.
    if (input && doc.activeElement === input) input.blur();

    win.__ccWall = null;
    leaveWalls(win);
    wall.removers.forEach(function (remove) { remove(); });
    wall.removers = [];
    endWallDrag(wall);
    if (wall.observer) wall.observer.disconnect();
    if (wall.frame && typeof win.cancelAnimationFrame === 'function') win.cancelAnimationFrame(wall.frame);
    wall.frame = 0;
    dropBag(wall);
    showBagColumn(wall, false);
    returnPlanButton(doc);
    if (wall.root) wall.root.remove();
    if (panel) panel.classList.remove('cc-walled', 'cc-wbench');
    if (container) {
      container.style.removeProperty('--ccz');
      container.style.removeProperty('--ccg');
    }

    win.__ccLayout = null;
    refit(win);
  }

  // Listens on target for as long as the wall is up; leaveWall takes every one of these off again.
  function listen(wall, target, type, listener, capture) {
    target.addEventListener(type, listener, !!capture);
    wall.removers.push(function () { target.removeEventListener(type, listener, !!capture); });
  }

  function wireWall(win, wall) {
    var doc = win.document;
    var root = wall.root;

    listen(wall, root, 'click', function (e) { wallClick(win, e); });
    listen(wall, root, 'input', function (e) { wallInput(win, e); });
    listen(wall, root, 'change', function (e) { saveIconSize(wall, e.target); });
    listen(wall, root, 'keydown', function (e) { wallKey(e); });
    listen(wall, wall.queueList, 'wheel', function (e) { scrollSideways(wall.queueList, e); });
    listen(wall, root, 'mousedown', function (e) { wallPress(win, e); });
    listen(wall, root, 'focus', function (e) { if (isSearchBox(e.target)) sendFocus(win, true); }, true);
    listen(wall, root, 'blur', function (e) { if (isSearchBox(e.target)) sendFocus(win, false); }, true);
    // The game's bag panel stands in for the bag column without Storage Hub, and its items go on the bench.
    listen(wall, doc, 'mousedown', function (e) {
      if (e.target.closest && e.target.closest('.item') && e.target.closest('.backpack-panel')) showSide(win, wall, 'bench');
    }, true);
    listen(wall, doc, 'mouseup', function () { wallRelease(win, true); }, true);
    listen(wall, doc, 'mouseout', function (e) { if (!e.relatedTarget) wallRelease(win, false); });
    listen(wall, win, 'blur', function () { wallRelease(win, false); });
    // A page that goes away takes its wall with it, and nothing the wall set up on the root page is left behind.
    listen(wall, win, 'pagehide', function () { leaveWall(win); });
  }

  // The mouse wheel moves the queue sideways, a wheel's step in lines or pages turned into pixels.
  function scrollSideways(row, e) {
    var room = row.scrollWidth - row.clientWidth;

    if (room <= 0) return;

    var delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;

    if (e.deltaMode === 1) delta *= WHEEL_LINE_PX;
    if (e.deltaMode === 2) delta *= row.clientWidth;

    e.preventDefault();
    row.scrollLeft = clamp(row.scrollLeft + delta, 0, room);
  }

  function isSearchBox(node) {
    return !!node && node.id === 'cc-wsearch';
  }

  // Tiles past the first few dozen are made only as the list is scrolled toward them: one observer watches one marker
  // under the last tile shown. A page without IntersectionObserver gets every tile at once.
  function watchMarker(win, wall) {
    var Observer = win.IntersectionObserver;

    if (typeof Observer !== 'function') {
      wall.limit = Infinity;

      return;
    }

    wall.observer = new Observer(function (seen) {
      var isNear = seen.some(function (entry) { return entry.isIntersecting; });

      if (!isNear || win.__ccWall !== wall || !wall.isMarkerShown) return;

      wall.limit += WALL_MORE;
      scheduleWall(win);
    }, { root: wall.list, rootMargin: '200px' });
  }

  // ---------------------------------------------------------------- the wall's parts

  function buildWall(win, wall) {
    var doc = win.document;
    var root = el(doc, 'div', 'cc-wroot');
    var row = el(doc, 'div', 'cc-wrow');
    var side = el(doc, 'div', 'cc-wside');

    root.id = WALL_ROOT;
    row.appendChild(buildWallList(win, wall));
    wall.sideTabs = side.appendChild(el(doc, 'div', 'cc-wtabs'));
    ['details', 'bench', 'materials'].forEach(function (side) {
      var tab = wall.sideTabs.appendChild(actionButton(doc, 'cc-wtab', null, 'side'));

      tab.setAttribute('data-side', side);
      tab.appendChild(el(doc, 'span'));
      tab.appendChild(el(doc, 'b'));
    });
    wall.details = el(doc, 'div', 'cc-wdet');
    wall.details.id = 'cc-wdet';
    side.appendChild(wall.details);
    row.appendChild(side);
    root.appendChild(row);
    root.appendChild(buildWallQueue(doc, wall));

    return root;
  }

  function buildWallList(win, wall) {
    var doc = win.document;
    var column = el(doc, 'div', 'cc-wall');
    var find = el(doc, 'div', 'cc-wfind');
    var input = el(doc, 'input');
    var bagLine = el(doc, 'div', 'cc-wbag');

    column.id = 'cc-wall';
    wall.column = column;
    wall.catRow = column.appendChild(el(doc, 'div', 'cc-wcats'));
    wall.filterRow = column.appendChild(el(doc, 'div', 'cc-wfilters'));
    input.id = 'cc-wsearch';
    input.type = 'text';
    input.spellcheck = false;
    input.autocomplete = 'off';
    wall.search = find.appendChild(input);
    wall.clearSearch = find.appendChild(actionButton(doc, 'cc-wx', GLYPH.cross, 'clear-search'));
    column.appendChild(buildSearchRow(doc, wall, find));
    wall.bagWord = bagLine.appendChild(el(doc, 'span'));
    wall.bagClear = bagLine.appendChild(actionButton(doc, 'cc-wx', GLYPH.cross, 'bag-clear'));
    bagLine.style.display = 'none';
    wall.bagLine = column.appendChild(bagLine);
    wall.list = column.appendChild(el(doc, 'div', 'cc-wlist'));
    wall.list.id = 'cc-wlist';
    wall.marker = wall.list.appendChild(el(doc, 'div', 'cc-wmore'));
    wall.marker.style.display = 'none';
    wall.isMarkerShown = false;
    wall.empty = wall.list.appendChild(el(doc, 'div', 'cc-wempty'));
    wall.empty.style.display = 'none';
    WALL_FILTERS.forEach(function (filter) {
      var chip = actionButton(doc, 'cc-wchip', null, 'filter');

      chip.setAttribute('data-filter', filter.id);
      chip.appendChild(el(doc, 'span'));
      chip.appendChild(el(doc, 'b'));
      wall.chips[filter.id] = wall.filterRow.appendChild(chip);
    });

    return column;
  }

  // The search box with the icon size slider at its end, between a small and a big square.
  function buildSearchRow(doc, wall, find) {
    var row = el(doc, 'div', 'cc-wsrow');
    var box = el(doc, 'div', 'cc-wsize');
    var sizer = el(doc, 'input');

    sizer.id = 'cc-wsizer';
    sizer.type = 'range';
    sizer.min = String(ICONS_MIN);
    sizer.max = String(ICONS_MAX);
    sizer.step = String(ICONS_STEP);
    row.appendChild(find);
    box.appendChild(el(doc, 'i'));
    wall.sizer = box.appendChild(sizer);
    box.appendChild(el(doc, 'i'));
    wall.sizeBox = row.appendChild(box);

    return row;
  }

  function buildWallQueue(doc, wall) {
    var strip = el(doc, 'div', 'cc-wqueue');

    strip.id = 'cc-wqueue';
    wall.queue = strip;
    wall.queueHead = strip.appendChild(el(doc, 'div', 'cc-wqhead'));
    // Kept across draws, so the strip stays where the player scrolled it.
    wall.queueList = strip.appendChild(el(doc, 'div', 'cc-wqlist'));
    wall.queueList.id = 'cc-wqlist';

    return strip;
  }

  // A button the wall's one click listener acts on, by what data-do names.
  function actionButton(doc, className, text, action) {
    var node = el(doc, 'button', className, text);

    node.type = 'button';
    node.setAttribute('data-do', action);

    return node;
  }

  // ---------------------------------------------------------------- drawing the wall

  // Asks for one draw at the next animation frame. Held while the mouse is down on the wall, so a button being
  // pressed is never rebuilt under the click; the release asks again.
  function scheduleWall(win) {
    var wall = win.__ccWall;

    if (!wall) return;

    wall.isDirty = true;

    if (wall.frame || wall.isPressed) return;

    wall.frame = typeof win.requestAnimationFrame === 'function'
      ? win.requestAnimationFrame(function () { drawWall(win, wall); })
      : setTimeout(function () { drawWall(win, wall); }, 16);
  }

  function drawWall(win, wall) {
    wall.frame = 0;

    if (win.__ccWall !== wall || !wall.isDirty || wall.isPressed) return;

    wall.isDirty = false;
    wall.draws += 1;

    try {
      drawIconSize(wall);
      drawBag(win, wall);
      redraw(wall.list, wallListInputs(win, wall), function () { drawWallList(win, wall); });
      markPick(wall);
      drawSideTabs(win, wall);
      redraw(wall.details, wallDetailInputs(win, wall), function () { drawDetails(win, wall); });
      redraw(wall.queue, [view.queue, view.running, view.paused, view.activeId, view.status, view.headsUp, view.yields, staminaOf(), win.__ccUi.recipeVersion], function () { drawWallQueue(win, wall); });
      if (wall.needsFit) fitWall(win, wall);
      win.__ccUi.renderFailures = 0;
    } catch (e) {
      win.__ccUi.renderFailures += 1;
      leaveWall(win);
      pageDiag(win, 'wall', 'could not draw the icon wall: ' + e);
    }
  }

  // Takes the size from the plugin only when the plugin's changed, so a view sent while the slider is being dragged
  // doesn't pull it back to the last saved size.
  function drawIconSize(wall) {
    if (wall.sizeSent !== view.iconSize) {
      wall.sizeSent = view.iconSize;
      wall.sizer.value = String(view.iconSize);
      showIconSize(wall, view.iconSize);
    }

    setTip(wall.sizeBox, say('iconSize', wall.sizeDrawn));
  }

  // Only the style changes, so no tile is drawn again however many there are.
  function showIconSize(wall, percent) {
    var scale = percent / 100;
    var style = wall.column.style;
    var details = wall.details.style;

    wall.sizeDrawn = percent;
    wall.column.classList.toggle('cc-small', percent < 90);
    style.setProperty('--cci', String(scale));
    style.setProperty('--ccm', String(Math.max(1, (1 + scale) / 2)));
    details.setProperty('--cci', String(scale));
    // The details' big picture shares its line with the name, so it stops growing sooner.
    details.setProperty('--ccp', String(Math.min(scale, 1.5)));
  }

  function saveIconSize(wall, node) {
    if (node !== wall.sizer) return;

    post('icons|' + wall.sizeDrawn);
    // Without focus the arrow keys go back to the game.
    node.blur();
  }

  function fitWall(win, wall) {
    // The page's drag counts on sizes staying as they are; the draw after the drop fits the wall.
    wall.needsFit = isGameDragging(win);
    if (wall.needsFit) return;

    growWall(win, wall);
    win.__ccLayout = null;
    refit(win);
  }

  function wallListInputs(win, wall) {
    var wallView = view.wall || {};

    return [win.__ccUi.recipeVersion, pageValue(win, 'noteCatNamesLoc'), wallView.owned, wallView.recent, view.keep.on, view.keep.byKey, view.marks, view.takesUnits, view.dyes, wall.filter, wall.group, wall.query, wall.bagPick, wall.limit];
  }

  function wallDetailInputs(win, wall) {
    if (wall.side === 'materials') return ['materials', view.totals, view.keep.on, view.keep.targets, view.queue.length, win.__ccUi.recipeVersion];

    var key = wall.pick;
    var colorKey = key ? colorKeyFor(win, key) : '';
    var owned = ownedOf(colorKey);

    return [key, wall.amount, colorKey, win.__ccUi.recipeVersion, (view.wall || {}).pick, owned, keptFor(colorKey), dyesOf(key), view.marks[key], view.running, view.keep.on, yieldOf(colorKey), view.takesUnits, staminaCost(colorKey)];
  }

  function ownedOf(key) {
    var owned = view.wall && view.wall.owned;

    return hasOwn(owned, key) ? owned[key] : 0;
  }

  // The tiles in the game's category order, locked ones last in each category. Tiles that exist are only shown,
  // hidden, moved or rewritten where they differ; a tile is made only the first time it would be seen.
  function drawWallList(win, wall) {
    var metas = pageValue(win, 'NOTE_CAT_META') || [];
    var entries = entriesOf(win, wall.query);
    var byGroup = {};
    var counts = {};
    var shownCount = 0;
    var seen = {};

    if (wall.filter === 'kept' && !view.keep.on) wall.filter = 'all';

    entries.forEach(function (entry) {
      (byGroup[entry.group] || (byGroup[entry.group] = [])).push(entry);
      if (entry.hits !== null && inGroup(wall, entry) && usesBagPick(wall, entry)) countFilters(counts, entry);
    });

    metas.forEach(function (meta) {
      var section = sectionFor(win, wall, meta);
      var place = 0;
      var visible = 0;
      var matches = 0;

      lockedLast(byGroup[meta.id] || []).forEach(function (entry) {
        var key = entry.recipe.recipeKey;
        var isMatch = isWallShown(wall, entry);
        var isInLimit = isMatch && shownCount < wall.limit;
        var tile = wall.tiles[key];

        seen[key] = true;

        if (isMatch) {
          matches += 1;
          shownCount += 1;
        }

        if (!tile && isInLimit) tile = wall.tiles[key] = makeTile(win.document, key);

        if (!tile) return;

        if (section.body.children[place] !== tile.node) section.body.insertBefore(tile.node, section.body.children[place] || null);

        place += 1;
        updateTile(wall, tile, entry);
        setDisplay(tile.node, isInLimit);
        if (isInLimit) visible += 1;
      });
      setDisplay(section.node, visible > 0);
      setText(section.name, groupName(win, meta));
      setText(section.count, String(matches));
    });
    dropVanishedTiles(wall.tiles, seen);
    drawRecent(win, wall, entries);
    drawWallHead(win, wall, metas, byGroup, counts, shownCount);
    drawMarker(wall, shownCount);
  }

  // The last recipes made, newest first, above the categories. Each is a second icon of a recipe the list below has
  // too, so it's left out of every count, and shown only while the whole list is.
  function drawRecent(win, wall, entries) {
    var recent = view.wall && view.wall.recent || [];
    var isShown = recent.length > 0 && wall.filter === 'all' && wall.group === ALL_GROUPS && !wall.query && !wall.bagPick;

    if (!isShown) {
      if (wall.sections.recent) setDisplay(wall.sections.recent.node, false);

      return;
    }

    var section = wall.sections.recent || (wall.sections.recent = makeSection(win, RECENT_ICON, RECENT_COLOR, say('recent')));
    var seen = {};
    var place = 0;

    if (section.node.parentNode !== wall.list) wall.list.insertBefore(section.node, wall.list.firstChild);

    recent.forEach(function (key) {
      var entry = entries.filter(function (each) { return each.recipe.recipeKey === key; })[0];

      if (!entry) return;

      var tile = wall.recentTiles[key] || (wall.recentTiles[key] = makeTile(win.document, key));

      seen[key] = true;

      if (section.body.children[place] !== tile.node) section.body.insertBefore(tile.node, section.body.children[place] || null);

      place += 1;
      updateTile(wall, tile, entry);
    });
    dropVanishedTiles(wall.recentTiles, seen);
    setText(section.name, say('recent'));
    setDisplay(section.node, place > 0);
  }

  function inGroup(wall, entry) {
    return wall.group === ALL_GROUPS || entry.group === wall.group;
  }

  // With an item picked in the bag column, only recipes that use it.
  function usesBagPick(wall, entry) {
    return !wall.bagPick || entry.mats.some(function (m) { return Number(m.id) === wall.bagPick; });
  }

  function inWallFilter(filter, entry) {
    if (filter === 'can') return entry.kind === 'now' || entry.kind === 'via';

    if (filter === 'fav') return !!entry.recipe.isFav;

    if (filter === 'kept') return keptFor(keptKeyOf(entry.recipe.recipeKey)) > 0;

    if (filter === 'unlocked') return entry.kind !== 'locked';

    return true;
  }

  function countFilters(counts, entry) {
    WALL_FILTERS.forEach(function (filter) {
      if (inWallFilter(filter.id, entry)) counts[filter.id] = (counts[filter.id] || 0) + 1;
    });
  }

  function isWallShown(wall, entry) {
    return entry.hits !== null && inGroup(wall, entry) && usesBagPick(wall, entry) && inWallFilter(wall.filter, entry);
  }

  // A category's box: a coloured head with its icon, name and count, then its tiles. Made once per category.
  function sectionFor(win, wall, meta) {
    if (wall.sections[meta.id]) return wall.sections[meta.id];

    var section = makeSection(win, meta.icon, GROUP_COLORS[meta.id] || GROUP_COLORS[0], groupName(win, meta));

    wall.list.insertBefore(section.node, wall.marker);
    wall.sections[meta.id] = section;

    return section;
  }

  function makeSection(win, icon, color, name) {
    var doc = win.document;
    var node = el(doc, 'div', 'cc-wgrp');
    var head = node.appendChild(el(doc, 'div', 'cc-wghead'));
    var section = { node: node, name: null, count: null, body: null };

    node.style.borderLeftColor = color;
    node.style.display = 'none';
    head.appendChild(groupIcon(doc, { icon: icon }, color));
    section.name = head.appendChild(el(doc, 'span', null, name));
    section.name.style.color = color;
    section.count = head.appendChild(el(doc, 'em'));
    section.body = node.appendChild(el(doc, 'div', 'cc-wtiles'));

    return section;
  }

  // The category's own icon from the game (NOTE_CAT_META's icon, the inside of a 24 by 24 line drawing), drawn in the
  // category's colour; a coloured dot when the game gives none.
  function groupIcon(doc, meta, color) {
    if (typeof meta.icon !== 'string' || !meta.icon) {
      var dot = el(doc, 'span', 'cc-wdot');

      dot.style.cssText = 'display:inline-block;width:12px;height:12px;border-radius:6px;background:' + color;

      return dot;
    }

    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="' + color + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + meta.icon + '</svg>';
    var img = el(doc, 'img');

    img.alt = '';
    img.width = 20;
    img.height = 20;
    img.src = 'data:image/svg+xml,' + encodeURIComponent(svg);

    return img;
  }

  // Six elements: the tile, its picture, the state mark, the favourite star, the keep bell and the count.
  function makeTile(doc, key) {
    var node = el(doc, 'div', 'cc-ic');
    var tile = { node: node, key: key, img: null, mark: null, count: null, icon: '', name: '', kind: '', isFav: false, isNew: false, isKept: false, isPicked: false };

    node.setAttribute('data-do', 'pick');
    node.setAttribute('data-key', key);
    tile.img = node.appendChild(el(doc, 'img', 'cc-ici'));
    tile.img.alt = '';
    tile.img.width = 40;
    tile.img.height = 40;
    tile.img.decoding = 'async';
    tile.mark = node.appendChild(el(doc, 'b'));
    node.appendChild(el(doc, 'u', null, STAR));
    node.appendChild(el(doc, 'i'));
    tile.count = node.appendChild(el(doc, 'em'));

    return tile;
  }

  // The recipe itself when it is kept in stock, else a color of it that is, else the recipe itself.
  function keptKeyOf(key) {
    if (keptFor(key) > 0) return key;

    var dyed = dyesOf(key).filter(function (dye) { return keptFor(dye.key) > 0; })[0];

    return dyed ? dyed.key : key;
  }

  function updateTile(wall, tile, entry) {
    var r = entry.recipe;
    var countedKey = keptKeyOf(r.recipeKey);
    var kept = keptFor(countedKey);
    var owned = ownedOf(countedKey);

    if (r.icon && tile.icon !== r.icon) {
      tile.icon = r.icon;
      tile.img.src = r.icon;
    }

    if (tile.name !== r.name) {
      tile.name = r.name;
      recipeTip(tile.node, tile.key, r.name);
    }

    tile.kind = entry.kind;
    tile.isFav = !!r.isFav;
    tile.isNew = !!r.isNew;
    tile.isKept = kept > 0;
    tile.isPicked = r.recipeKey === wall.pick;
    setClass(tile.node, tileClass(tile));
    setText(tile.mark, STATE_MARK[entry.kind] || '');
    drawTileCount(tile.count, owned, kept);
  }

  function tileClass(tile) {
    return 'cc-ic k-' + tile.kind + (tile.isFav ? ' fav' : '') + (tile.isKept ? ' kept' : '') + (tile.isNew ? ' new' : '') + (tile.isPicked ? ' sel' : '');
  }

  // Shown only when the home holds some or the recipe is kept in stock, never a bare 0. A kept recipe reads owned/kept,
  // yellow while it is under the amount kept.
  function drawTileCount(count, owned, kept) {
    var text = kept > 0 ? owned + '/' + kept : owned > 0 ? String(owned) : '';
    var isLow = kept > 0 && owned < kept;
    var isLong = text.length > 5;

    // A long count breaks after the slash when small icons have no room for it on one line.
    setText(count, isLong ? text.replace('/', '/\u200b') : text);
    setClass(count, isLow && isLong ? 'low long' : isLow ? 'low' : isLong ? 'long' : '');
  }

  // A tip on a part the wall keeps, written only when it changed.
  function setTip(node, text) {
    if (text && node.getAttribute('data-slip-tip') !== text) node.setAttribute('data-slip-tip', text);
  }

  function dropVanishedTiles(tiles, seen) {
    Object.keys(tiles).forEach(function (key) {
      if (seen[key]) return;

      tiles[key].node.remove();
      delete tiles[key];
    });
  }

  // A new pick changes the tiles of the recipe let go of and of the one picked, and no other.
  function markPick(wall) {
    if (wall.pickDrawn === wall.pick) return;

    [wall.tiles[wall.pickDrawn], wall.recentTiles[wall.pickDrawn], wall.tiles[wall.pick], wall.recentTiles[wall.pick]].forEach(function (tile) {
      if (!tile) return;

      tile.isPicked = tile.key === wall.pick;
      setClass(tile.node, tileClass(tile));
    });
    wall.pickDrawn = wall.pick;
  }

  function drawWallHead(win, wall, metas, byGroup, counts, shownCount) {
    var isEmpty = shownCount === 0;

    if (wall.search.placeholder !== say('search')) wall.search.placeholder = say('search');
    setTip(wall.clearSearch, say('clearSearch'));
    setTip(wall.bagClear, say('usesItemTip'));
    setText(wall.bagWord, wall.bagPick ? say('usesItem', wall.bagName) : '');
    setDisplay(wall.bagLine, !!wall.bagPick);
    drawCategoryRow(win, wall, metas, byGroup);
    WALL_FILTERS.forEach(function (filter) {
      var chip = wall.chips[filter.id];

      setClass(chip, 'cc-wchip' + (wall.filter === filter.id ? ' on' : ''));
      setText(chip.children[0], say(filter.label));
      setText(chip.children[1], String(counts[filter.id] || 0));
      setDisplay(chip, filter.id !== 'kept' || view.keep.on);
    });
    setDisplay(wall.empty, isEmpty);
    setText(wall.empty, isEmpty ? (wall.query ? say('noMatch', wall.query) : say('noRecipes')) : '');
  }

  // All, then one button per category with recipes in it, in the game's order, each with its icon and name as the tip.
  function drawCategoryRow(win, wall, metas, byGroup) {
    var doc = win.document;

    if (!wall.cats.all) {
      wall.cats.all = wall.catRow.appendChild(actionButton(doc, 'cc-wcat', null, 'group'));
      wall.cats.all.setAttribute('data-group', String(ALL_GROUPS));
    }

    setText(wall.cats.all, say('filterAll'));
    setTip(wall.cats.all, say('allGroups'));
    setClass(wall.cats.all, 'cc-wcat' + (wall.group === ALL_GROUPS ? ' on' : ''));
    metas.forEach(function (meta) {
      var color = GROUP_COLORS[meta.id] || GROUP_COLORS[0];
      var cat = wall.cats[meta.id];

      if (!cat) {
        cat = wall.cats[meta.id] = wall.catRow.appendChild(actionButton(doc, 'cc-wcat', null, 'group'));
        cat.setAttribute('data-group', String(meta.id));
        cat.style.borderBottomColor = color;
        cat.appendChild(groupIcon(doc, meta, color));
        cat.appendChild(el(doc, 'span'));
      }

      // The game can send the names in the player's language after the first draw.
      setText(cat.children[1], groupName(win, meta));
      setTip(cat, groupName(win, meta));
      setClass(cat, 'cc-wcat' + (wall.group === meta.id ? ' on' : ''));
      setDisplay(cat, !!byGroup[meta.id]);
    });
  }

  // The marker sits under the last tile shown and is there only while more tiles wait. It is watched again after each
  // step, since the observer speaks only when the marker comes into view, and it may still be in view.
  function drawMarker(wall, shownCount) {
    var isShown = shownCount > wall.limit;
    var wasShown = wall.isMarkerShown;

    wall.isMarkerShown = isShown;
    setDisplay(wall.marker, isShown);

    if (!wall.observer || !isShown || wall.watchedLimit === wall.limit && wasShown) return;

    wall.watchedLimit = wall.limit;
    wall.observer.unobserve(wall.marker);
    wall.observer.observe(wall.marker);
  }

  // ---------------------------------------------------------------- the picked recipe's details

  function pickedEntry(win, key) {
    var r = recipesOf(win).filter(function (recipe) { return recipe.recipeKey === key; })[0];

    if (!r) return null;

    var mats = materialsOf(win, r);

    return { recipe: r, kind: kindOf(r, mats), mats: mats };
  }

  // The plugin's details are for one recipe, colour and amount; until it answers for the ones shown, the needs come
  // from the game's list.
  function wallPickFor(key, amount) {
    var pick = view.wall && view.wall.pick;

    return pick && pick.key === key && pick.crafts === amount ? pick : null;
  }

  // The right side shows the picked recipe, the game's bench or what the whole queue takes. The bench stays laid out behind the details, so the
  // game keeps its size right.
  function drawSideTabs(win, wall) {
    var isBench = wall.side === 'bench';
    var words = { details: say('detailsTab'), bench: say('workbench'), materials: say('materials') };
    var shortCount = view.totals.filter(function (total) { return total.short > 0; }).length;

    Array.prototype.forEach.call(wall.sideTabs.children, function (tab) {
      var side = tab.getAttribute('data-side');

      setText(tab.children[0], words[side]);
      setText(tab.children[1], side === 'materials' && shortCount ? String(shortCount) : '');
      setClass(tab, 'cc-wtab' + (side === wall.side ? ' on' : ''));
    });
    win.document.querySelector('.combined-panel').classList.toggle('cc-wbench', isBench);
  }

  // At once, since a drag that has begun needs the bench under the mouse, and a press holds the wall's draws back.
  function showSide(win, wall, side) {
    wall.isSideLent = false;

    if (wall.side === side) return;

    wall.side = side;
    drawSideTabs(win, wall);
  }

  function drawDetails(win, wall) {
    var doc = win.document;
    var box = wall.details;

    box.innerHTML = '';

    if (wall.side === 'materials') {
      drawMaterials(doc, box, iconsOf(win));

      return;
    }

    var entry = wall.pick ? pickedEntry(win, wall.pick) : null;

    if (!entry) {
      box.appendChild(el(doc, 'div', 'cc-whint', say('pickHint')));

      return;
    }

    var colorKey = colorKeyFor(win, wall.pick);
    var plan = wallPickFor(colorKey, wall.amount);
    var icons = iconsOf(win);

    box.appendChild(detailTop(win, entry, colorKey, wall.amount));
    if (view.keep.on) box.appendChild(keepLine(doc, colorKey, entry.kind === 'locked'));
    if (dyesOf(wall.pick).length) box.appendChild(dyeLine(win, wall.pick, colorKey));
    box.appendChild(el(doc, 'div', 'cc-wh', say('needsHead')));
    needLines(entry, plan, wall.amount).forEach(function (need) { box.appendChild(needLine(doc, icons, need)); });

    if (plan && plan.missing.length) {
      box.appendChild(el(doc, 'div', 'cc-wh', say('stillNeed')));
      plan.missing.forEach(function (missing) { appendMissing(doc, box, icons, missing); });
    }

    if (plan && plan.first.length) {
      box.appendChild(el(doc, 'div', 'cc-wh', say('madeFirst')));
      plan.first.forEach(function (step) { box.appendChild(stepLine(doc, icons, step)); });
    }

    box.appendChild(buyLine(doc, wall, entry, plan));
  }

  function detailTop(win, entry, colorKey, amount) {
    var doc = win.document;
    var r = entry.recipe;
    var top = el(doc, 'div', 'cc-wdtop');
    var plate = top.appendChild(el(doc, 'div', 'cc-wplate'));
    var text = top.appendChild(el(doc, 'div'));
    var each = yieldOf(colorKey);
    var dye = dyesOf(r.recipeKey).filter(function (d) { return d.key === colorKey; })[0];
    var cost = staminaCost(colorKey);
    var fav = actionButton(doc, 'cc-wfav' + (r.isFav ? ' on' : ''), STAR, 'fav');

    if (r.icon) plate.appendChild(sizedPicture(doc, r.icon, 60));
    if (each > 1) plate.appendChild(el(doc, 'em', null, 'x' + each));
    text.appendChild(el(doc, 'div', 'cc-wdname', dye ? r.name + ' (' + dye.color + ')' : r.name));
    text.appendChild(el(doc, 'span', 'cc-wst k-' + entry.kind, stateWord(entry)));
    text.appendChild(el(doc, 'div', 'cc-wown', say('youOwn', ownedOf(colorKey))));
    if (cost) text.appendChild(el(doc, 'div', 'cc-wown', say('staminaCost', cost * amount)));
    tip(fav, r.isFav ? say('unfavoriteTip') : say('favoriteTip'));
    top.appendChild(fav);

    return top;
  }

  function stateWord(entry) {
    if (entry.kind === 'locked') return entry.recipe.craftLockText || say('locked');

    return say({ now: 'canMakeNow', via: 'filterVia', short: 'filterShort' }[entry.kind]);
  }

  function sizedPicture(doc, src, size) {
    var img = el(doc, 'img');

    img.alt = '';
    img.width = size;
    img.height = size;
    img.decoding = 'async';
    img.src = src;

    return img;
  }

  function keepLine(doc, key, isLocked) {
    var kept = keptFor(key);
    var line = el(doc, 'div', 'cc-wkeep');

    line.appendChild(el(doc, 'i'));
    line.appendChild(el(doc, 'span', null, say('keepInStock')));
    line.appendChild(stepButtons(doc, 'keep', kept ? String(kept) : say('keepOff'), isLocked));
    tip(line, say('keepTip', kept || DEFAULT_KEEP));

    return line;
  }

  function stepButtons(doc, name, value, isDisabled) {
    var box = el(doc, 'span', 'cc-wstep');
    var less = box.appendChild(actionButton(doc, 'cc-wbtn', GLYPH.minus, name + '-less'));

    box.appendChild(el(doc, 'span', 'cc-wval', value));

    var more = box.appendChild(actionButton(doc, 'cc-wbtn', '+', name + '-more'));

    tip(less, say('oneLess'));
    tip(more, say('oneMore'));
    less.disabled = !!isDisabled;
    more.disabled = !!isDisabled;

    return box;
  }

  function dyeLine(win, plainKey, pickedKey) {
    var doc = win.document;
    var row = el(doc, 'div', 'cc-wdyes');
    var plainDot = row.appendChild(actionButton(doc, 'cc-wdye' + (pickedKey === plainKey ? ' on' : ''), null, 'dye'));

    plainDot.setAttribute('data-key', '');
    tip(plainDot, say('plainTip'));
    dyesOf(plainKey).forEach(function (d) {
      var isShort = (d.have || 0) < (d.need || 1);
      var dot = row.appendChild(actionButton(doc, 'cc-wdye' + (d.key === pickedKey ? ' on' : '') + (isShort ? ' out' : ''), null, 'dye'));

      dot.setAttribute('data-key', d.key);
      tip(dot, say('dyeTip', d.color, d.need || 1, d.have || 0));
      if (HEX.test(d.hex || '')) dot.style.background = d.hex;
      dot.appendChild(el(doc, 'em', null, String(d.have || 0)));
    });

    return row;
  }

  // What the amount set takes and what the home holds, from the plugin once it has answered, else from the game's list.
  function needLines(entry, plan, amount) {
    if (plan) return plan.needs.map(function (need) { return { name: need.name, need: need.need, have: need.have }; });

    return entry.mats.map(function (m) { return { name: m.name, need: (m.need || 0) * amount, have: m.have || 0, icon: m.icon }; });
  }

  function needLine(doc, icons, need) {
    var line = el(doc, 'div', 'cc-wln');
    var src = need.icon || icons.byName[need.name];

    itemTip(line, need.name);
    if (src) line.appendChild(sizedPicture(doc, src, 22));
    line.appendChild(el(doc, 'span', null, need.name));
    line.appendChild(el(doc, 'b', need.have >= need.need ? 'ok' : 'no', String(need.have)));
    line.appendChild(el(doc, 'small', null, '/' + need.need));

    return line;
  }

  function appendMissing(doc, box, icons, missing) {
    var line = el(doc, 'div', 'cc-wln');
    var src = icons.byName[missing.name];

    itemTip(line, missing.name);
    if (src) line.appendChild(sizedPicture(doc, src, 22));
    line.appendChild(el(doc, 'span', null, missing.name));
    line.appendChild(el(doc, 'b', 'no', say('shortCount', missing.short)));
    box.appendChild(line);
    box.appendChild(el(doc, 'div', 'cc-whow', missing.how));
  }

  function stepLine(doc, icons, step) {
    var line = el(doc, 'div', 'cc-wln');
    var src = icons.byKey[step.key];

    if (src) line.appendChild(sizedPicture(doc, src, 22));
    line.appendChild(el(doc, 'span', null, step.name));
    line.appendChild(el(doc, 'small', null, say('craft', step.crafts)));

    return line;
  }

  // The amount with minus, plus and Max, then Craft and Add to queue. Max waits for the plugin's count; Craft waits
  // while the queue holds the bench.
  function buyLine(doc, wall, entry, plan) {
    var line = el(doc, 'div', 'cc-wbuy');
    var isLocked = entry.kind === 'locked';
    var most = plan ? plan.max : 0;
    var max = actionButton(doc, 'cc-wbtn', say('max'), 'max');
    var craft = actionButton(doc, 'cc-wgo', say('craftNow'), 'craft');
    var add = actionButton(doc, 'cc-wgo add', say('addToQueue'), 'add');

    line.appendChild(stepButtons(doc, 'amt', String(wall.amount), false));
    tip(max, say('maxTip'));
    max.disabled = most < 1;
    line.appendChild(max);
    tip(craft, say('craftNowTip'));
    craft.disabled = isLocked || view.running;
    line.appendChild(craft);
    tip(add, say('addTip'));
    add.disabled = isLocked;
    line.appendChild(add);

    return line;
  }

  // Everything the queue takes, short ones marked, then the recipes kept in stock.
  function drawMaterials(doc, box, icons) {
    var targets = view.keep.on ? view.keep.targets : [];

    box.appendChild(el(doc, 'div', 'cc-wh', say('queueTab')));

    if (!view.totals.length) box.appendChild(el(doc, 'div', 'cc-wown', view.queue.length ? say('noMaterials') : say('nothingQueued')));

    view.totals.forEach(function (total) { box.appendChild(needLine(doc, icons, total)); });

    if (!targets.length) return;

    box.appendChild(el(doc, 'div', 'cc-wh', say('keepInStock')));
    targets.forEach(function (target) { box.appendChild(targetLine(doc, icons, target)); });
  }

  function targetLine(doc, icons, target) {
    var stop = actionButton(doc, 'cc-wx', GLYPH.cross, 'unkeep');
    var isCounted = typeof target.have === 'number';
    var line = needLine(doc, icons, { name: target.name, need: target.count, have: isCounted ? target.have : '?', icon: icons.byKey[target.key] });

    stop.setAttribute('data-item', target.item);
    line.appendChild(tip(stop, say('unkeepTip', target.name)));

    return line;
  }

  // ---------------------------------------------------------------- the queue along the bottom

  function drawWallQueue(win, wall) {
    var doc = win.document;
    var head = wall.queueHead;
    var list = wall.queueList;
    var state = view.paused ? 'paused' : view.running ? 'running' : 'idle';
    var note = queueNote();
    var icons = iconsOf(win);
    var scrolledTo = list.scrollLeft;

    head.innerHTML = '';
    list.innerHTML = '';
    wall.progress = null;
    head.appendChild(el(doc, 'span', null, say('queueTab')));
    head.appendChild(el(doc, 'span', 'cc-wpill ' + state, say({ idle: 'idle', running: 'crafting', paused: 'paused' }[state])));
    if (view.queue.length) head.appendChild(el(doc, 'span', 'cc-wqsum', queueSummary()));
    head.appendChild(tip(el(doc, 'span', 'cc-wqnote' + (note.isBad ? ' bad' : ''), note.text), note.text));
    head.appendChild(tip(wallStamina(doc), say('queueNeedsTip')));
    head.appendChild(wallQueueActions(doc));

    if (!view.queue.length) list.appendChild(el(doc, 'div', 'cc-wqempty', say('wallQueueEmpty')));

    view.queue.forEach(function (order, index) { list.appendChild(wallQueueRow(doc, wall, icons, order, index)); });
    // An emptied list goes back to its start.
    if (scrolledTo) list.scrollLeft = scrolledTo;
    mirrorProgress(win);
  }

  function queueNote() {
    var stamina = staminaOf();

    if (!view.running && view.headsUp) return { text: view.headsUp, isBad: true };

    if (!view.status && stamina && stamina.out === true && view.queue.length) return { text: say('outOfStamina'), isBad: true };

    return { text: view.status, isBad: false };
  }

  function queueSummary() {
    var crafts = view.queue.reduce(function (sum, order) { return sum + order.crafts; }, 0);

    return say('orderSummary', say('order', view.queue.length), say('craft', crafts));
  }

  // The stamina the player has, and what the queue takes.
  function wallStamina(doc) {
    var line = el(doc, 'span', 'cc-wsta');
    var stamina = staminaOf();

    if (!stamina || typeof stamina.have !== 'number') return line;

    var needed = queueStamina();

    line.appendChild(el(doc, 'span', null, say('staminaHave', stamina.have)));
    if (needed) line.appendChild(el(doc, 'span', null, say('queueNeeds', needed)));
    if (stamina.out === true || needed > stamina.have) line.className += ' bad';

    return line;
  }

  function wallQueueActions(doc) {
    var bar = el(doc, 'div', 'cc-wqact');
    var orders = view.queue.length;

    if (view.running) {
      bar.appendChild(tip(actionButton(doc, 'cc-wbtn', say('stop'), 'q-stop'), say('stopTip')));

      return bar;
    }

    var clear = bar.appendChild(tip(actionButton(doc, 'cc-wbtn', say('clear'), 'q-clear'), say('clearTip')));
    var start = bar.appendChild(tip(actionButton(doc, 'cc-wgo', say('craftQueue'), 'q-start'), say('craftQueueTip')));

    clear.disabled = !orders;
    start.disabled = !orders;

    return bar;
  }

  // An order: drag handle, picture, name, crafts, and what it is waiting on when a part is missing.
  function wallQueueRow(doc, wall, icons, order, index) {
    var look = STATE_LOOK[order.state] || '';
    var isActive = view.running && order.id === view.activeId;
    var row = el(doc, 'div', 'cc-wqrow' + (isActive ? ' active' : '') + (look === 'short' ? ' short' : ''));
    var handle = row.appendChild(el(doc, 'span', 'cc-wqh', GLYPH.handle));
    var main = el(doc, 'div', 'cc-wqmain');
    var remove = actionButton(doc, 'cc-wx', GLYPH.cross, 'q-remove');
    var stateText = order.state === 'ready' ? say('ready') : order.note;

    row.setAttribute('data-index', index);
    handle.setAttribute('data-drag', String(order.id));
    handle.setAttribute('data-index', index);
    tip(handle, say('dragTip'));
    if (icons.byKey[order.key]) row.appendChild(sizedPicture(doc, icons.byKey[order.key], 34));
    itemTip(main.appendChild(el(doc, 'div', 'cc-wqname', order.name)), order.name);
    main.appendChild(orderLine(doc, order));
    if (look) main.appendChild(tip(el(doc, 'div', 'cc-wqst ' + look, stateText), stateText));
    row.appendChild(main);
    row.appendChild(orderAmount(doc, order));
    remove.setAttribute('data-id', String(order.id));
    row.appendChild(tip(remove, say('removeTip')));
    if (isActive) wall.progress = row.appendChild(el(doc, 'div', 'cc-wqbar')).appendChild(el(doc, 'i'));

    return row;
  }

  // How many crafts, with the stamina they take in the tip, and a mark on an order the hub queued to refill a kept item.
  function orderLine(doc, order) {
    var cost = staminaCost(order.key);
    var crafts = craftsLine(order);
    var line = el(doc, 'div', 'cc-wqsub');

    if (order.topUp) line.appendChild(el(doc, 'span', 'cc-wqtag', say('topUp')));
    line.appendChild(el(doc, 'span', null, crafts));

    return tip(line, cost ? say('orderSummary', crafts, say('staminaCost', cost * order.crafts)) : crafts);
  }

  function orderAmount(doc, order) {
    var steps = stepButtons(doc, 'q-amt', String(order.crafts), false);

    steps.children[0].disabled = order.crafts < 2;
    steps.children[0].setAttribute('data-id', String(order.id));
    steps.children[2].setAttribute('data-id', String(order.id));

    return steps;
  }

  // ---------------------------------------------------------------- the wall's input

  // The element with data-do the event came from, or null; never past the wall's root.
  function actionOf(wall, target) {
    for (var node = target; node && node !== wall.root.parentElement; node = node.parentElement) {
      if (node.getAttribute && node.getAttribute('data-do')) return node;
    }

    return null;
  }

  function wallClick(win, e) {
    var wall = win.__ccWall;
    var node = wall ? actionOf(wall, e.target) : null;

    if (!node || node.disabled) return;

    (WALL_ACTIONS[node.getAttribute('data-do')] || function () {})(win, wall, node);
    scheduleWall(win);
  }

  var WALL_ACTIONS = {
    pick: function (win, wall, node) { pickTile(win, wall, node.getAttribute('data-key')); },
    group: function (win, wall, node) {
      wall.group = Number(node.getAttribute('data-group'));
      wall.list.scrollTop = 0;
    },
    filter: function (win, wall, node) {
      wall.filter = node.getAttribute('data-filter');
      wall.list.scrollTop = 0;
    },
    'clear-search': function (win, wall) {
      wall.search.value = '';
      wall.query = '';
      wall.list.scrollTop = 0;
      wall.search.focus();
    },
    'bag-clear': function (win, wall) {
      wall.bagPick = 0;
      wall.bagName = '';
    },
    fav: function (win, wall) { toggleFavorite(win, wall.pick); },
    'amt-less': function (win, wall) { setAmount(win, wall, wall.amount - 1); },
    'amt-more': function (win, wall) { setAmount(win, wall, wall.amount + 1); },
    max: function (win, wall) {
      var plan = wallPickFor(colorKeyFor(win, wall.pick), wall.amount);

      if (plan && plan.max > 0) setAmount(win, wall, plan.max);
    },
    'keep-less': function (win, wall) { stepKeep(win, wall, -1); },
    unkeep: function (win, wall, node) { post('unkeep|' + node.getAttribute('data-item')); },
    'keep-more': function (win, wall) { stepKeep(win, wall, 1); },
    dye: function (win, wall, node) {
      var colorKey = node.getAttribute('data-key');

      if (colorKey) win.__ccUi.colors[wall.pick] = colorKey;
      else delete win.__ccUi.colors[wall.pick];

      postPick(win, wall);
    },
    craft: function (win, wall) { post('chain|' + encodeURIComponent(colorKeyFor(win, wall.pick)) + '|' + wall.amount); },
    add: function (win, wall) { post('add|' + encodeURIComponent(colorKeyFor(win, wall.pick)) + '|' + wall.amount); },
    'q-remove': function (win, wall, node) { post('remove|' + node.getAttribute('data-id')); },
    'q-amt-less': function (win, wall, node) { stepOrder(node.getAttribute('data-id'), -1); },
    'q-amt-more': function (win, wall, node) { stepOrder(node.getAttribute('data-id'), 1); },
    side: function (win, wall, node) { showSide(win, wall, node.getAttribute('data-side')); },
    'q-stop': function () { post('stop'); },
    'q-clear': function () { post('clear'); },
    'q-start': function () { post('start'); }
  };

  // The order counts ahead of the plugin's answer, so a second quick click still adds; the answer replaces the queue.
  function stepOrder(id, step) {
    var order = view.queue.filter(function (o) { return String(o.id) === id; })[0];

    if (!order || order.crafts + step < 1) return;

    order.crafts += step;
    post('amount|' + id + '|' + order.crafts);
    // Even an answer that is the same view as before is taken, which puts a refused change back.
    lastViewText = '';
  }

  // Picking a tile shows its details and lays it on the bench, as a click on the game's list does.
  function pickTile(win, wall, key) {
    showSide(win, wall, 'details');
    if (wall.pick !== key) wall.details.scrollTop = 0;

    var r = recipesOf(win).filter(function (recipe) { return recipe.recipeKey === key; })[0];

    if (!r) return;

    if (wall.pick !== key) {
      wall.pick = key;
      wall.amount = 1;
    }

    postPick(win, wall);
    pickRecipe(win, colorKeyFor(win, key), r.craftLocked);
  }

  // Tells the plugin which recipe, colour and amount the details are for, so it can say what is missing.
  function postPick(win, wall) {
    post('pick|' + encodeURIComponent(colorKeyFor(win, wall.pick)) + '|' + wall.amount);
  }

  function setAmount(win, wall, amount) {
    var next = clamp(amount, 1, MAX_AMOUNT);

    if (next === wall.amount) return;

    wall.amount = next;
    postPick(win, wall);
  }

  function stepKeep(win, wall, step) {
    var key = colorKeyFor(win, wall.pick);
    var kept = keptFor(key);
    var next = clamp(kept + step, 0, MAX_KEEP);

    if (next !== kept) post('keep|' + encodeURIComponent(key) + '|' + next);
  }

  // Through the page's own star (toggleRecipeFav), which tells the game and draws its list again; the page then hands
  // the hub its recipes with the new mark.
  function toggleFavorite(win, key) {
    var r = recipesOf(win).filter(function (recipe) { return recipe.recipeKey === key; })[0];

    if (!r) return;

    if (typeof win.toggleRecipeFav === 'function') win.toggleRecipeFav(r, null);
    else send(win, 'RECIPE_FAV', { recipeKey: key, fav: !r.isFav });
  }

  function wallInput(win, e) {
    var wall = win.__ccWall;

    if (!wall) return;

    if (e.target === wall.sizer) {
      showIconSize(wall, Number(e.target.value));
      setTip(wall.sizeBox, say('iconSize', wall.sizeDrawn));

      return;
    }

    if (!isSearchBox(e.target)) return;

    wall.query = lower(e.target.value).trim();
    wall.list.scrollTop = 0;
    scheduleWall(win);
  }

  // The game's keys stay off while the player types; while the input method is open, Enter picks a word.
  function wallKey(e) {
    if (!isSearchBox(e.target)) return;

    e.stopPropagation();

    if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) e.target.blur();
  }

  function wallPress(win, e) {
    var wall = win.__ccWall;
    var handle = wall ? dragHandleOf(wall, e.target) : null;

    if (!wall) return;

    wall.isPressed = true;

    if (!handle) return;

    e.preventDefault();
    startWallDrag(win, wall, handle);
  }

  function dragHandleOf(wall, target) {
    for (var node = target; node && node !== wall.root; node = node.parentElement) {
      if (node.getAttribute && node.getAttribute('data-drag')) return node;
    }

    return null;
  }

  // The release ends a press and a drag. A release outside the page is never heard, so leaving the page or the page
  // losing focus ends them too, without moving anything.
  function wallRelease(win, isDrop) {
    var wall = win.__ccWall;

    if (!wall) return;

    if (wall.drag) {
      var drag = endWallDrag(wall);

      if (isDrop && drag.to !== drag.from && !isNaN(drag.to)) post('move|' + drag.id + '|' + drag.to);
    }

    wall.isPressed = false;
    if (wall.isDirty) scheduleWall(win);
    dropSliderFocus(win, wall);
  }

  // A click on the slider that leaves the size as it was sends no change event, and the game ignores its keys while an
  // input has focus. It waits for the mouse up to finish, so a real change is saved first.
  function dropSliderFocus(win, wall) {
    if (win.document.activeElement !== wall.sizer) return;

    setTimeout(function () { wall.sizer.blur(); }, 0);
  }

  // The mouse is followed only while an order is dragged.
  function startWallDrag(win, wall, handle) {
    var from = parseInt(handle.getAttribute('data-index'), 10);
    var row = handle.parentElement;
    var follow = function (e) { dragWallOver(wall, e.target); };

    wall.drag = { id: handle.getAttribute('data-drag'), from: from, to: from, row: row, follow: follow, doc: win.document };
    row.classList.add('drag');
    win.document.addEventListener('mousemove', follow, true);
  }

  function dragWallOver(wall, target) {
    var drag = wall.drag;
    var row = drag && target && target.closest ? target.closest('.cc-wqrow') : null;

    if (!row || !row.parentElement) return;

    drag.to = parseInt(row.getAttribute('data-index'), 10);
    Array.prototype.forEach.call(row.parentElement.children, function (other) {
      other.classList.toggle('drop', other === row && drag.to !== drag.from);
    });
  }

  function endWallDrag(wall) {
    var drag = wall.drag;

    if (!drag) return null;

    wall.drag = null;
    drag.doc.removeEventListener('mousemove', drag.follow, true);

    if (drag.row && drag.row.parentElement) {
      Array.prototype.forEach.call(drag.row.parentElement.children, function (row) {
        row.classList.remove('drag');
        row.classList.remove('drop');
      });
    }

    return drag;
  }

  // ---------------------------------------------------------------- the bag column (Storage Hub)

  // Storage Hub's bag column, when it is loaded with its BagColumn setting on (window.__slbagcolumn, version 1). Read
  // at each draw, so it can arrive after the hub or leave again; the root page's slbagcolumn event asks for a draw.
  function bagApi() {
    var api = window.__slbagcolumn;

    return api && api.v === 1 && typeof api.mount === 'function' ? api : null;
  }

  // Mounted only while the wall is up. A column that went away, or lost its host when the game rebuilt the page, is
  // taken down and mounted again. Without the column the game's bag panel stays where it is.
  function drawBag(win, wall) {
    var bag = wall.bag;
    var api = bagApi();

    if (bag.handle && (bag.api !== api || !bag.host.isConnected)) dropBag(wall);
    if (!api) bag.refusedBy = null;
    if (!bag.handle && api && bag.refusedBy !== api) mountBag(win, wall, api);

    showBagColumn(wall, !!bag.handle);

    if (bag.handle) needFromBag(win, wall);
  }

  function mountBag(win, wall, api) {
    var doc = win.document;
    var container = doc.querySelector('.ui-container');
    var bag = wall.bag;
    var mount = {};
    var handle = null;

    if (!container) return;

    var host = el(doc, 'div', 'cc-bagcol');

    host.id = BAG_HOST;
    container.insertBefore(host, container.children[0] || null);

    try {
      handle = api.mount(host, {
        kind: 'workbench',
        onPick: function (configId, name) {
          if (win.__ccWall !== wall || bag.mount !== mount) return;

          wall.bagPick = Number(configId) || 0;
          wall.bagName = wall.bagPick ? String(name || '') : '';
          wall.list.scrollTop = 0;
          scheduleWall(win);
        },
        dropTarget: function () {
          showSide(win, wall, 'bench');

          return doc.getElementById('workbench-grid');
        }
      });
    } catch (e) {
      pageDiag(win, 'bag-mount', 'the bag column could not be added: ' + e);
    }

    if (!handle || typeof handle.unmount !== 'function') {
      host.remove();
      bag.refusedBy = api;

      return;
    }

    bag.api = api;
    bag.handle = handle;
    bag.host = host;
    bag.mount = mount;
    bag.needKey = '';
    sizeColumn(win, host, container);
  }

  function dropBag(wall) {
    var bag = wall.bag;

    if (bag.handle) {
      try {
        bag.handle.unmount();
      } catch (e) {}
    }

    if (bag.host) bag.host.remove();

    bag.api = null;
    bag.handle = null;
    bag.host = null;
    bag.mount = null;
    bag.needKey = '';
    wall.bagPick = 0;
    wall.bagName = '';
  }

  // The game's bag panel is hidden only while the column stands in for it; it stays in the page, since the column
  // moves items through it.
  function showBagColumn(wall, isShown) {
    var container = wall.win.document.querySelector('.ui-container');

    if (!container || container.classList.contains('cc-bagcol-on') === isShown) return;

    container.classList.toggle('cc-bagcol-on', isShown);
    wall.isBagHidden = isShown;
    wall.needsFit = true;
  }

  // The materials the picked recipe takes, told to the column only when that list changes.
  function needFromBag(win, wall) {
    var entry = wall.pick ? pickedEntry(win, wall.pick) : null;
    var ids = entry ? entry.mats.map(function (m) { return Number(m.id); }).filter(function (id) { return id > 0; }) : [];
    var key = ids.join(',');
    var bag = wall.bag;

    if (key === bag.needKey) return;

    bag.needKey = key;

    try {
      bag.handle.need(ids);
    } catch (e) {
      pageDiag(win, 'bag-need', 'the bag column could not show what the recipe needs: ' + e);
    }
  }

  function joinWalls(win) {
    if (walls.indexOf(win) < 0) walls.push(win);

    if (walls.length === 1 && typeof window.addEventListener === 'function') window.addEventListener('slbagcolumn', bagColumnChanged);
  }

  function leaveWalls(win) {
    var index = walls.indexOf(win);

    if (index >= 0) walls.splice(index, 1);

    if (index >= 0 && !walls.length && typeof window.removeEventListener === 'function') window.removeEventListener('slbagcolumn', bagColumnChanged);
  }

  function bagColumnChanged() {
    walls.slice().forEach(scheduleWall);
  }

  // ---------------------------------------------------------------- drawing

  // A page the hub has failed to draw on RENDER_TRIES times in a row is left alone until the game or the plugin sends
  // something new, so a failure that happens every time is not retried at every poll.
  function renderWindow(win) {
    if (!install(win)) return;

    var ui = win.__ccUi;

    if (ui.renderFailures >= RENDER_TRIES) return;

    // The normal screen stays until the plugin has read the bench.
    if (view.wall) renderWall(win);
  }

  function renderOne(win) {
    try {
      renderWindow(win);
    } catch (e) {
      pageDiag(win, 'render', 'could not draw on the workbench page: ' + e);
    }
  }

  function renderAll() {
    benchWindows().forEach(renderOne);
  }

  // The plugin sends its view often, mostly unchanged; the same view again draws nothing. A different one also lets a
  // hub that gave up drawing try again.
  function setData(next) {
    var text = next ? JSON.stringify(next) : '';

    if (!next || text === lastViewText) return;

    lastViewText = text;
    view = next;
    benchWindows().forEach(function (win) {
      if (win.__ccUi) win.__ccUi.renderFailures = 0;
    });
    renderAll();
  }

  // The queue's clicks, made the way the page makes them: picking a recipe sends what a row click sends, crafting
  // sets the quantity box and presses the page's craft button (so its own lock still applies), and confirming runs
  // the page's own result-close, which also resets the page's progress overlay.
  var ACTIONS = {
    recipe: function (win, core, key) { core.UnitySendEvent('RECIPE_CLICK', { recipeKey: key }); },
    craft: function (win, core, qty) {
      win.eval('craftQty = clampQty(' + Math.max(1, Math.floor(qty)) + '); renderQtyRow();');
      win.document.getElementById('btn-craft').click();
    },
    confirm: function (win, core) {
      if (typeof win.closeCrafting === 'function') win.closeCrafting();
      else core.UnitySendEvent('RESULT_CONFIRM');
    }
  };

  // The plugin retries a click that failed, so each kind of failure is reported once, and again only after that kind
  // of click has worked in between.
  function act(kind, arg) {
    var win = actingWindow();
    var core = win ? benchCore(win) : null;

    if (!core || !ACTIONS[kind]) {
      diag(actProblems, 'none-' + kind, 'no workbench page for ' + kind);

      return;
    }

    forget(actProblems, 'none-' + kind);
    isQueueActing = true;

    try {
      ACTIONS[kind](win, core, arg);
      forget(actProblems, 'fail-' + kind);
    } catch (e) {
      diag(actProblems, 'fail-' + kind, kind + ' failed on the workbench page: ' + e);
    } finally {
      isQueueActing = false;
    }
  }

  // The page the hub is on, ahead of one that is still loading or that the hub could not hook into.
  function actingWindow() {
    var wins = benchWindows();
    var installed = wins.filter(function (win) { return win.__ccInstalled; });

    return installed[0] || wins[0] || null;
  }

  // Installs on a newly opened bench, puts the wall back if the page lost it, shows the bench when a craft comes up on
  // it, and keeps the running order's bar in step with the game's.
  // With nothing changed it reads the page and writes nothing. Its own poll rather than the Toolkit's page watch: it
  // works on every open bench at every check, at half the watch's rate, and reports a frame that stays out of reach.
  setInterval(function () {
    benchFrames().forEach(function (frame) {
      try {
        pollFrame(frame);
      } catch (e) {
        diag(frame, 'poll', 'the crafting hub could not keep up with the workbench page: ' + e);
      }
    });
  }, POLL_MS);

  function pollFrame(frame) {
    var win = reachFrame(frame);

    if (!win) return;

    if (!install(win)) {
      noteBadShape(win);

      return;
    }

    // The wall draws when something it shows changes, so the poll only puts it back if the game rebuilt the page.
    if (!win.document.getElementById(WALL_ROOT)) renderOne(win);

    fitAfterDrag(win);
    followCraftOverlay(win);
    resumeCraftBar(win);
    mirrorProgress(win);
  }

  // A drag that ends without changing anything draws nothing, so a fit held back by it is done here.
  function fitAfterDrag(win) {
    var wall = win.__ccWall;

    if (!wall || wall.isDirty) return;

    if (wall.needsFit) fitWall(win, wall);
    else if (!win.__ccLayout) refit(win);
  }

  // A frame the root cannot reach for a moment while it loads is normal; one that stays out of reach is reported.
  function reachFrame(frame) {
    try {
      var win = benchWindowOf(frame);

      frame.__ccDenied = 0;

      return win;
    } catch (e) {
      frame.__ccDenied = (frame.__ccDenied || 0) + 1;

      if (frame.__ccDenied >= SETTLE_POLLS) diag(frame, 'access', 'cannot reach the workbench page: ' + e);

      return null;
    }
  }

  window.__craftinghub = { setData: setData, setFurniture: setFurniture, act: act };
  post('ready');
})();
