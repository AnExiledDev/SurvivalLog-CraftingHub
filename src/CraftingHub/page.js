// Crafting Hub's half in the game's web UI. Runs in Root.html, the document every game page iframe sits in, and
// reaches into the workbench page (ToolTable.html, a same-origin iframe) to swap its recipe list for a searchable
// two-column one and to add a craft queue column beside it. The bench itself becomes a tab of the bag's panel, so the
// screen has one column fewer. The game's list stays in the page, hidden, and the game keeps rebuilding it as
// before; the hub's list is redrawn right after each rebuild. Every craft it starts goes through the workbench page's
// own core.UnitySendEvent, exactly like a click. Talks to the plugin with "slmod|craftinghub|<verb>|<args>" through
// Exiled's Toolkit's page API (window.ExiledToolkit) and is driven by window.__craftinghub.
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
  var PRESS_LIMIT_MS = 2000;
  var ALL_GROUPS = -1;
  var WHEEL_LINE_PX = 16;
  var HOVER_SWITCH_MS = 400;
  var TIP_DELAY_MS = 400;
  var BENCH_TAB = 'cc-tab-bench';
  var HUB_ROOTS = ['cc-mid', 'cc-queue', 'cc-panel', BENCH_TAB];

  // Built from char codes so the file stays ASCII.
  var GLYPH = {
    open: String.fromCharCode(0x25bc),
    closed: String.fromCharCode(0x25b6),
    handle: String.fromCharCode(0x2630),
    minus: String.fromCharCode(0x2212),
    times: String.fromCharCode(0xd7),
    cross: String.fromCharCode(0x2715)
  };

  // Each filter's label is the word under its key.
  var FILTERS = [
    { id: 'all', label: 'filterAll' },
    { id: 'unlocked', label: 'filterUnlocked' },
    { id: 'now', label: 'filterNow' },
    { id: 'via', label: 'filterVia' },
    { id: 'short', label: 'filterShort' },
    { id: 'kept', label: 'filterKept' }
  ];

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
    shortOf: 'Short: {0}',
    cannotMake: 'Cannot make now',
    clearSearch: 'Clear the search',
    search: 'Search recipes or materials',
    recipes: 'Recipes',
    outOfStamina: 'Stamina too low to craft. Rest, then press "Craft queue" to carry on.',
    keepInStock: 'Keep in stock',
    keepInStockAside: 'topped up when you open a workbench',
    craftQueue: 'Craft queue',
    materials: 'Materials',
    materialsAside: 'need / you have',
    countOf: '{0} of {1}',
    noMatch: 'No recipes match "{0}".',
    noRecipes: 'No recipes match this filter.',
    allGroups: 'All groups',
    canMakeCount: '{0} / {1} can make',
    staminaCost: '{0} stamina',
    add: 'Add',
    addTip: 'Add this many crafts to the queue',
    keepTip: 'Keep {0} of this in your home. Opening any workbench queues the crafts to top it back up.',
    keepStopTip: 'Stop keeping this in stock',
    queueEmptyHint: 'The queue is empty. Use Add on any recipe.',
    idle: 'Idle',
    crafting: 'Crafting',
    paused: 'Paused',
    stamina: 'Stamina',
    staminaHave: 'Stamina {0}',
    staminaOut: '{0} (out)',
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
    itemSep: ', ',
    workbench: 'Workbench',
    topUp: 'Top-up',
    noMaterials: 'No materials to show.',
    nothingQueued: 'Nothing queued.',
    shortN: 'short {0}',
    shortItem: '{0} short {1}',
    enough: 'ok',
    craftingNow: 'Crafting...',
    stop: 'Stop',
    stopTip: 'Stop the queue. Nothing more is started, and the queue is kept.',
    clear: 'Clear',
    clearTip: 'Empty the queue',
    queueIsEmpty: 'Queue is empty',
    craftQueueTip: 'Craft everything in the queue, making intermediates as needed',
    nothingKept: 'Nothing kept in stock. Use the bell on any recipe.',
    unkeepTip: 'Stop keeping {0} in stock',
    craftChain: 'Craft with intermediates',
    craftChainTip: 'Make the missing intermediates first, then this, using the amount set on its recipe card',
    queueTab: 'Queue',
    queueNeeds: 'queue needs {0}',
    queueNeedsTip: 'Stamina the queued orders take, not counting the intermediates made on the way',
    shortCount: '{0} short',
    allCovered: 'Nothing missing',
    showAll: 'show all {0}',
    materialsTip: 'Show or hide every material the queue uses',
    amountTip: 'How many crafts Add puts in the queue',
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
    usesItem: 'Uses {0}',
    usesItemTip: 'Show every recipe again',
    wallQueueEmpty: 'The queue is empty. Pick a recipe and press Add to queue.'
  };

  // The plugin's order states, as the colours the list uses for the same meaning.
  // A dye's color as the game writes it; anything else is left to the stylesheet's grey.
  var HEX = /^#[0-9a-fA-F]{3,8}$/;

  var STATE_LOOK = { ready: 'now', via: 'via', short: 'short', locked: 'short', unlisted: 'short' };

  var view = { marks: {}, queue: [], running: false, paused: false, activeId: 0, status: '', headsUp: '', totals: [], yields: {}, keep: { on: false, targets: [], byKey: {} }, takesUnits: false, dyes: {}, craftSpeed: 0 };
  var selectedKey = '';
  // The plugin's last view as it was sent, so the same view sent again draws nothing.
  var lastViewText = '';
  var hasSkippedRender = false;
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
      filter: 'all',
      group: ALL_GROUPS,
      amounts: {},
      // The colored recipe key picked on each dyeable card, by the card's plain key; absent means plain.
      colors: {},
      drag: null,
      view: 'bag',
      hover: null,
      isOverlayShown: false,
      isOverlayPending: false,
      isOwnCraft: true,
      isTabOff: false,
      dragCoord: null,
      renderFailures: 0,
      recipesSig: null,
      recipeVersion: 0,
      mats: {},
      icons: null,
      matsOpen: false,
      queueTab: 'queue',
      tipNode: null,
      barMisses: 0
    };
    selectedKey = '';
    wrapRenderer(win);
    wrapSend(win, core);
    wrapGridHitTests(win);
    wireDragGuards(win);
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

  // The game rebuilds its own, hidden, list on every recipe message. The hub's list is redrawn in the same turn, so
  // nothing flickers, and the search box is never part of what is redrawn, so it keeps its text and focus.
  function wrapRenderer(win) {
    var original = win.renderRecipes;

    win.renderRecipes = function () {
      var result = original.apply(this, arguments);

      noteRecipes(win);
      refresh();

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
        noteSend(win, action, data);
      } catch (e) {
        pageDiag(win, 'send', 'could not follow what the workbench page sent: ' + e);
      }

      return original.apply(this, arguments);
    };
  }

  // Which recipe the player (or the queue) lays on the bench, for the "Craft with intermediates" line, and whose craft
  // starts next. The player's own picks, and anything dropped on the bench grid, bring the bench tab up; the queue's
  // picks do not.
  function noteSend(win, action, data) {
    if (action === 'CRAFT') win.__ccUi.isOwnCraft = !isQueueActing;

    if (action === 'RECIPE_CLICK' && data && data.recipeKey) {
      selectedKey = data.recipeKey;

      if (!isQueueActing && !win.__ccWall) showView(win, 'bench');

      refresh();
    }

    if (!win.__ccWall && isDropOnBench(win, action, data)) showView(win, 'bench');
  }

  // The page sends ITEM_MOVE for a drag from one of its grids and GROUND_PICK_TO for one from the ground row.
  function isDropOnBench(win, action, data) {
    if (!data || (action !== 'ITEM_MOVE' && action !== 'GROUND_PICK_TO')) return false;

    var bench = pageValue(win, 'workbench');
    var owner = bench && typeof bench.getOwnerId === 'function' ? bench.getOwnerId() : 0;
    var target = action === 'ITEM_MOVE' ? data.toOwnerId : data.ownerId;

    return !!owner && target === owner;
  }

  // The page's drag keeps where each grid was, and the zoom, from the moment it starts. Switching the bag panel's view
  // mid-drag moves the grids, so their hit tests drop what was kept and look where the grids are now; the page looks
  // these up on the grid at every call.
  function wrapGridHitTests(win) {
    ['backpack', 'workbench'].forEach(function (name) {
      var grid = pageValue(win, name);

      if (!grid || typeof grid.isMouseOver !== 'function' || typeof grid.getGridCoordinates !== 'function') {
        pageDiag(win, 'grid-' + name, 'the workbench page\'s ' + name + ' grid changed shape; a drop may land where it was before a tab switch');

        return;
      }

      var isMouseOver = grid.isMouseOver;
      var getGridCoordinates = grid.getGridCoordinates;

      grid.isMouseOver = function (clientX, clientY) {
        return isMouseOver.call(this, clientX, clientY, null);
      };
      grid.getGridCoordinates = function (clientX, clientY, itemW, itemH) {
        return getGridCoordinates.call(this, clientX, clientY, itemW, itemH, null, null);
      };
    });
  }

  // The hub's stylesheet, put in each workbench page it draws on.
  var CSS = [
    '.ui-container.cc-wide{align-items:flex-start}',
    '.combined-panel.cc-hub .notes-section{display:none!important}',
    '.combined-panel.cc-hub:not(.no-notes){min-height:820px}',
    '.combined-panel.cc-hub.no-notes #cc-mid{display:none}',
    '.combined-panel.cc-hub .workbench-section{border-right:1px solid rgba(220,188,120,.11)}',
    '.backpack-panel.cc-tabbed>.workbench-section{width:auto;align-self:stretch;border-right:none;border-radius:10px}',
    '.backpack-panel.cc-tabbed:not(.cc-bench-view)>.workbench-section{display:none}',
    '.backpack-panel.cc-tabbed>.workbench-section>h2{display:none}',
    '.backpack-panel.cc-tabbed #crafting-overlay{border-radius:10px}',
    '.backpack-panel.cc-bench-view>.weight-section,.backpack-panel.cc-bench-view>#bagToolbar{display:none!important}',
    // Out of sight rather than hidden: the page still measures the bag grid, and a drop can never land on it.
    '.backpack-panel.cc-bench-view>#backpack-grid,.backpack-panel.cc-bench-view>#rack-rows{position:absolute!important;left:-20000px!important;top:0!important;visibility:hidden!important}',
    // The game pads the bag grid out to its widest tab (a large rack is far wider than the bag) and sizes the tab
    // bar to match; with the hub's columns beside it that empty width squeezes them. The panel fits the tab shown.
    '.backpack-panel.cc-tabbed>#backpack-grid{margin-left:0!important;margin-right:0!important}',
    '.backpack-panel.cc-tabbed>.left-tabs{width:0!important;min-width:100%!important}',
    '.backpack-panel.cc-bench-view .left-tab.active:not(#cc-tab-bench){color:var(--text-dim);background:rgba(8,8,10,.55);border-color:rgba(255,255,255,.10);box-shadow:none;cursor:pointer}',
    '.backpack-panel.cc-tabbed+.combined-panel #cc-mid{border-top-left-radius:14px;border-bottom-left-radius:14px}',
    '.backpack-panel.cc-tabbed+.combined-panel.no-notes #cc-queue{border-radius:14px}',
    '.cc-col{display:flex;flex-direction:column;min-height:0;box-sizing:border-box;padding:14px 16px;font-size:13px;color:#f0e8d8;overflow:hidden}',
    '#cc-mid{width:680px;flex:none;border-right:1px solid rgba(220,188,120,.11);background:rgba(30,24,18,.45)}',
    '#cc-queue{width:420px;flex:none;background:rgba(30,24,18,.38);border-top-right-radius:14px;border-bottom-right-radius:14px}',
    '.cc-col button{font-family:inherit}',
    '.cc-title{display:flex;align-items:center;gap:10px;margin:0 0 12px;font-size:16px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:#FFC83A;text-shadow:0 0 12px rgba(255,200,58,.35);flex:none}',
    '.cc-title::before{content:"";width:4px;height:17px;background:#FFC83A;box-shadow:0 0 8px rgba(255,200,58,.35);flex:none}',
    '.cc-title .cc-dim{margin-left:auto;letter-spacing:0;text-transform:none;text-shadow:none}',
    '.cc-title .fpx-entry{font-weight:400;text-transform:none;text-shadow:none}',
    '.cc-grow{flex:1}',
    '.cc-dim{color:#a89a82;font-size:12px;font-weight:400}',
    '.cc-search{display:flex;align-items:center;gap:8px;background:rgba(20,14,8,.5);border:1px solid rgba(220,188,120,.20);border-radius:4px;padding:0 12px;height:36px;margin-top:10px;flex:none}',
    '.cc-search:focus-within{border-color:rgba(255,200,58,.6)}',
    '.cc-search::before{content:"";width:9px;height:9px;border:2px solid #a89a82;border-radius:50%;flex:none}',
    '.cc-search input{flex:1;min-width:0;background:transparent;border:0;outline:0;color:#f0e8d8;font-size:14px;font-family:inherit}',
    '.cc-search input::placeholder{color:#7a6e5a}',
    '.cc-search-clear{border:0;background:transparent;color:#a89a82;cursor:pointer;font-size:14px}',
    '.cc-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;flex:none}',
    '.cc-chips.cc-slide{flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden}',
    '.cc-slide::-webkit-scrollbar{height:3px}',
    '.cc-slide::-webkit-scrollbar-thumb{background:rgba(255,200,58,.3);border-radius:2px}',
    '.cc-fchip{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:4px;border:1px solid rgba(220,188,120,.20);background:rgba(255,240,210,.04);color:#cbbfa8;cursor:pointer;font-size:13px;flex:none;white-space:nowrap}',
    '.cc-fchip:hover{border-color:rgba(255,200,58,.6);color:#fff}',
    '.cc-fchip .n{font-size:11px;min-width:18px;text-align:center;padding:0 5px;border-radius:8px;background:rgba(255,240,210,.1);color:#cbbfa8}',
    '.cc-fchip.on{color:#FFC83A;background:rgba(255,200,58,.13);border-color:#FFC83A;box-shadow:0 0 12px rgba(255,200,58,.16)}',
    '.cc-fchip.on .n{background:#FFC83A;color:#2a1f10;font-weight:700}',
    '.cc-fchip .n.z{opacity:.6}',
    '#cc-filters{margin-top:0}',
    '.cc-slide .cc-fchip{padding:3px 10px;font-size:12px;border-color:rgba(220,188,120,.11);background:transparent;color:#a89a82}',
    '.cc-slide .cc-fchip .n{background:transparent;color:#7a6e5a;padding:0;min-width:0}',
    '.cc-slide .cc-fchip.on{color:#FFC83A;border-color:rgba(255,200,58,.6);background:rgba(255,200,58,.08);box-shadow:none}',
    '.cc-slide .cc-fchip.on .n{background:transparent;color:#FFC83A}',
    '.cc-list{flex:1;min-height:0;overflow-y:auto;margin-top:10px;padding-right:6px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 8px;align-content:start}',
    '.cc-scroll::-webkit-scrollbar{width:5px}',
    '.cc-scroll::-webkit-scrollbar-thumb{background:rgba(255,200,58,.3);border-radius:3px}',
    '.cc-ghead{grid-column:1/-1;display:flex;align-items:center;gap:8px;padding:8px 2px 2px;color:#cbbfa8;font-weight:700;cursor:pointer;font-size:12px;letter-spacing:2px;text-transform:uppercase}',
    '.cc-ghead:hover{color:#fff}',
    '.cc-gline{flex:1;height:1px;background:linear-gradient(90deg,rgba(220,188,120,.20),transparent)}',
    '.cc-arrow{font-size:9px;color:#7a6e5a;width:10px}',
    '.cc-gcount{font-size:12px;font-weight:400;letter-spacing:0;text-transform:none;color:#7a6e5a}',
    '.cc-card{display:grid;grid-template-columns:44px minmax(0,1fr);gap:6px 10px;align-items:center;align-content:space-between;padding:8px 10px;background:rgba(70,58,44,.55);border:1px solid rgba(220,188,120,.11);border-radius:4px;min-width:0}',
    '.cc-card:hover{background:rgba(84,70,52,.7);border-color:rgba(255,200,58,.35)}',
    '.cc-card.cc-k-locked{opacity:.55}',
    '.cc-card-ic,.cc-card-name{cursor:pointer}',
    '.cc-card.cc-k-locked .cc-card-ic,.cc-card.cc-k-locked .cc-card-name{cursor:default}',
    '.cc-card.cc-sel{border-color:#FFC83A;box-shadow:inset 0 0 0 1px rgba(255,200,58,.25)}',
    '.cc-card-ic{position:relative;width:44px;height:44px;background:rgba(10,8,6,.55);border-radius:4px;display:flex;align-items:center;justify-content:center;border:1px solid rgba(0,0,0,.5)}',
    '.cc-card-ic img{width:36px;height:36px;object-fit:contain}',
    '.cc-yield{position:absolute;right:-4px;bottom:-4px;background:#FFC83A;color:#2a1f10;font-size:11px;font-weight:700;border-radius:3px;padding:0 4px}',
    '.cc-card-head{min-width:0}',
    '.cc-card-name{font-weight:700;font-size:14px;line-height:18px;color:#fff;overflow-wrap:break-word}',
    '.cc-new{display:inline-block;font-size:10px;font-weight:700;color:#2a1f10;background:#FFC83A;border-radius:3px;padding:0 5px;margin-left:6px;vertical-align:2px}',
    '.cc-card-st{display:flex;align-items:center;gap:6px;min-width:0;margin-top:1px;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.cc-card-st::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor;flex:none}',
    '.cc-st-now{color:#8cc56a}.cc-st-via{color:#e9b955}.cc-st-short{color:#e0876a}.cc-st-locked{color:#a89a82}',
    '.cc-cost{display:inline-flex;align-items:center;gap:3px;flex:none;font-size:12px;color:#a89a82;white-space:nowrap}',
    '.cc-cost::before,.cc-qcost::before{content:"";width:12px;height:12px;background:#e9b955;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Cpath d=%27M13 2 4 14h6l-1 8 9-12h-6z%27/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Cpath d=%27M13 2 4 14h6l-1 8 9-12h-6z%27/%3E%3C/svg%3E") center/contain no-repeat;flex:none}',
    '.cc-mats{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:4px 10px}',
    '.cc-mats:empty{display:none}',
    '.cc-mat{display:inline-flex;align-items:center;gap:3px;font-size:12px;color:#cbbfa8}',
    '.cc-mat img{width:20px;height:20px;object-fit:contain}',
    '.cc-mat b{font-weight:600;color:#f0e8d8}',
    '.cc-mat small{color:#7a6e5a;font-size:11px}',
    '.cc-mat.via b{color:#e9b955}.cc-mat.no b{color:#e0876a}',
    '.cc-mat.hit{box-shadow:0 0 0 1px #FFC83A;border-radius:3px}',
    '.cc-card-foot{grid-column:1/-1;display:flex;align-items:center;gap:6px;min-width:0;padding-top:6px;border-top:1px solid rgba(220,188,120,.11)}',
    '.cc-pin{position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;border:1px solid rgba(220,188,120,.20);background:transparent;color:#7a6e5a;border-radius:4px;cursor:pointer;flex:none;padding:0}',
    '.cc-pin i{width:14px;height:14px;background:currentColor;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Cpath d=%27M12 2a6 6 0 0 0-6 6v4l-2 3v1h16v-1l-2-3V8a6 6 0 0 0-6-6zm-2 16a2 2 0 0 0 4 0z%27/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Cpath d=%27M12 2a6 6 0 0 0-6 6v4l-2 3v1h16v-1l-2-3V8a6 6 0 0 0-6-6zm-2 16a2 2 0 0 0 4 0z%27/%3E%3C/svg%3E") center/contain no-repeat}',
    '.cc-pin:hover{color:#f0e8d8}',
    '.cc-pin.on{color:#FFC83A;border-color:rgba(255,200,58,.5)}',
    '.cc-pin em{position:absolute;top:-7px;right:-7px;font-style:normal;font-size:10px;font-weight:700;padding:0 4px;border-radius:3px;background:#FFC83A;color:#2a1f10}',
    '.cc-add{height:28px;padding:0 14px;border-radius:4px;border:1px solid rgba(255,200,58,.6);background:rgba(255,200,58,.12);color:#FFC83A;font-weight:700;font-size:13px;cursor:pointer}',
    '.cc-add:hover{background:rgba(255,200,58,.22)}',
    '.cc-add[disabled],.cc-pin[disabled]{filter:grayscale(1);opacity:.35;cursor:default}',
    '.cc-dyes{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:5px;padding-top:6px}',
    '.cc-dye{position:relative;width:22px;height:22px;border-radius:50%;border:2px solid rgba(220,188,120,.25);cursor:pointer;flex:none;padding:0;box-sizing:border-box}',
    '.cc-dye.plain{background:repeating-linear-gradient(45deg,#3a3226 0 3px,#5a4e3c 3px 6px)}',
    '.cc-dye.out{opacity:.4}',
    '.cc-dye.on{border-color:#FFC83A;box-shadow:0 0 0 1px #FFC83A}',
    '.cc-dye em{position:absolute;bottom:-6px;right:-7px;font-style:normal;font-size:9px;font-weight:700;padding:0 3px;border-radius:3px;background:#2a1f10;color:#f0e8d8;line-height:12px}',
    '.cc-stepper{display:inline-flex;align-items:center;height:28px;border:1px solid rgba(220,188,120,.20);border-radius:4px;overflow:hidden;background:rgba(20,14,8,.5);flex:none}',
    '.cc-stepper button{width:24px;height:100%;border:0;background:rgba(255,240,210,.06);color:#cbbfa8;font-size:14px;cursor:pointer;line-height:1;padding:0}',
    '.cc-stepper button:hover{background:rgba(255,200,58,.18);color:#FFC83A}',
    '.cc-val{min-width:26px;text-align:center;font-weight:700;color:#fff;font-size:13px}',
    '.cc-empty{grid-column:1/-1;text-align:center;color:#a89a82;padding:30px}',
    '.cc-stat{display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:4px;background:rgba(20,14,8,.45);border:1px solid rgba(220,188,120,.11);flex:none}',
    '.cc-pill{font-size:12px;padding:2px 9px;border-radius:3px;font-weight:700;flex:none}',
    '.cc-pill.idle{background:rgba(255,240,210,.1);color:#cbbfa8}',
    '.cc-pill.running{background:#8cc56a;color:#1d2a12}',
    '.cc-pill.paused{background:#e9b955;color:#2a1f10}',
    '.cc-sta{flex:1;min-width:0}',
    '.cc-sta-t{display:flex;align-items:center;gap:8px;font-size:12px;color:#a89a82}',
    '.cc-stamina{font-size:12px;font-weight:600;color:#f0e8d8;white-space:nowrap}',
    '.cc-stamina:empty{display:none}',
    '.cc-stamina.cc-warn{color:#ffd0c2;background:rgba(224,135,106,.25);border:1px solid #e0876a;border-radius:3px;padding:0 6px}',
    '.cc-qneed{white-space:nowrap}',
    '.cc-meter{position:relative;height:6px;margin-top:4px;border-radius:3px;background:rgba(255,240,210,.08);overflow:hidden}',
    '.cc-meter i,.cc-meter u,.cc-meter b{position:absolute;top:0;bottom:0;left:0;width:0}',
    '.cc-meter i{background:linear-gradient(90deg,#6f9c4f,#8cc56a);border-radius:3px}',
    '.cc-meter u{background:repeating-linear-gradient(135deg,rgba(255,200,58,.85) 0 3px,rgba(255,200,58,.45) 3px 6px)}',
    '.cc-meter b{background:#e0876a}',
    '.cc-meter.out i{background:#e0876a}',
    '.cc-banner{background:rgba(233,185,85,.10);border:1px solid rgba(233,185,85,.4);color:#f1d79b;border-radius:4px;padding:8px 12px;font-size:12px;margin-top:8px}',
    '.cc-banner.bad{background:rgba(224,135,106,.12);border-color:rgba(224,135,106,.45);color:#f4c9b8}',
    '.cc-outbar{flex:none;font-size:13px;font-weight:700}',
    '.cc-hint{font-size:12px;color:#a89a82;margin:8px 0 0;padding:0 2px}',
    '.cc-notes{flex:none}',
    '.cc-qtabs{margin-top:12px}',
    '.cc-pane{flex:1 1 auto;min-height:0;display:flex;flex-direction:column}',
    '.cc-qlist{flex:1 1 auto;min-height:110px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;padding-right:4px;margin-top:10px}',
    '.cc-qrow{position:relative;display:flex;align-items:center;gap:8px;background:rgba(70,58,44,.55);border:1px solid rgba(220,188,120,.11);border-radius:4px;padding:7px 8px 7px 6px;flex:none}',
    '.cc-qrow.topup{border-left:2px dashed #e9b955}',
    '.cc-qrow.active{border-color:rgba(140,197,106,.55);box-shadow:inset 3px 0 0 #8cc56a}',
    '.cc-qrow.short{border-color:rgba(224,135,106,.45)}',
    '.cc-qrow.drag{opacity:.4}',
    '.cc-qrow.drop{box-shadow:0 -2px 0 #FFC83A}',
    '.cc-handle{cursor:grab;color:#7a6e5a;font-size:14px;padding:0 2px}',
    '.cc-qic{width:36px;height:36px;object-fit:contain;flex:none}',
    '.cc-qmain{flex:1;min-width:0}',
    '.cc-qname{font-weight:700;color:#fff;font-size:14px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:break-word}',
    '.cc-tag{display:inline-block;font-size:10px;font-weight:700;color:#FFC83A;border:1px solid rgba(255,200,58,.5);border-radius:3px;padding:0 5px;margin-left:6px;vertical-align:1px}',
    '.cc-qsub{font-size:12px;color:#a89a82}',
    '.cc-qcost{display:inline-flex;align-items:center;gap:2px;margin-left:8px}',
    '.cc-qst{font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    // What an order is short of and what unlocks it is the part to read, so it is never cut off.
    '.cc-qst.cc-st-short{white-space:normal;overflow-wrap:break-word}',
    '.cc-prog{height:4px;background:rgba(255,240,210,.08);border-radius:2px;overflow:hidden;margin-top:4px}',
    '.cc-prog i{display:block;height:100%;width:100%;transform-origin:0 50%;transform:scaleX(0);transition:transform .5s linear;background:linear-gradient(90deg,#c08a1e,#FFC83A)}',
    '.cc-prog.paused i{background:linear-gradient(90deg,#7a6a44,#a99560)}',
    '.cc-x{height:24px;width:24px;border:0;background:transparent;color:#7a6e5a;border-radius:4px;cursor:pointer;font-size:12px;line-height:1;padding:0;flex:none}',
    '.cc-x:hover{color:#e0876a;background:rgba(224,135,106,.12)}',
    '.cc-sect{margin-top:10px;border-top:1px solid rgba(220,188,120,.11);padding-top:10px;flex:none}',
    '.cc-sect h4{margin:0;font-size:12px;color:#cbbfa8;display:flex;align-items:center;gap:8px;font-weight:700;letter-spacing:2px;text-transform:uppercase}',
    '.cc-sect h4 .cc-dim{letter-spacing:0;text-transform:none}',
    '.cc-fold{cursor:pointer}',
    '.cc-fold:hover{color:#fff}',
    '.cc-shorts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}',
    '.cc-shorts:empty{display:none}',
    '.cc-short{display:inline-flex;align-items:center;gap:4px;font-size:12px;padding:2px 8px 2px 3px;border-radius:3px;color:#e0876a;background:rgba(224,135,106,.1);border:1px solid rgba(224,135,106,.35)}',
    '.cc-short img{width:20px;height:20px;object-fit:contain}',
    '.cc-totwrap{max-height:150px;overflow-y:auto;margin-top:6px}',
    '.cc-tot{width:100%;border-collapse:collapse;font-size:12px}',
    '.cc-tot td{padding:3px 4px;border-bottom:1px solid rgba(220,188,120,.11);color:#cbbfa8}',
    '.cc-tot td.r{text-align:right;font-weight:700;width:56px}',
    '.cc-tot tr.no td{color:#e0876a}',
    '.cc-tot td.cc-st-now{color:#8cc56a}',
    '.cc-tot img{width:18px;height:18px;vertical-align:-4px;object-fit:contain;margin-right:5px}',
    '.cc-actions{display:flex;align-items:center;gap:8px;margin-top:12px;flex:none}',
    '.cc-actions .cc-dim{flex:1}',
    '.cc-btn{height:34px;padding:0 14px;border-radius:4px;border:1px solid rgba(220,188,120,.20);background:linear-gradient(180deg,rgba(92,78,60,.9),rgba(66,55,42,.92));color:#f0e8d8;cursor:pointer;font-size:13px}',
    '.cc-btn:hover{border-color:#FFC83A}',
    '.cc-btn[disabled]{opacity:.4;cursor:default}',
    '.cc-go{height:48px;padding:0 28px;border-radius:4px;border:1px solid #ffd36a;background:linear-gradient(180deg,#ffd25a,#e8a91c);color:#2a1f10;font-size:17px;font-weight:800;letter-spacing:2px;text-transform:uppercase;box-shadow:0 0 16px rgba(255,200,58,.25);cursor:pointer}',
    '.cc-go[disabled]{filter:grayscale(.8);opacity:.5;cursor:default;box-shadow:none}',
    '.cc-stop{height:48px;padding:0 28px;border-radius:4px;border:1px solid rgba(224,135,106,.7);background:rgba(224,135,106,.14);color:#f4c9b8;font-size:17px;font-weight:800;letter-spacing:2px;text-transform:uppercase;cursor:pointer}',
    '.cc-keeps{flex:1 1 auto;min-height:110px;display:flex;flex-direction:column;gap:5px;overflow-y:auto;margin-top:10px;padding-right:4px}',
    '.cc-keep{display:flex;align-items:center;gap:10px;background:rgba(70,58,44,.55);border:1px solid rgba(220,188,120,.11);border-radius:4px;padding:6px 8px;flex:none}',
    '.cc-keep img{width:32px;height:32px;object-fit:contain;flex:none}',
    '.cc-kname{font-size:14px;font-weight:700;color:#fff;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.cc-kbar{width:70px;flex:none;height:6px;background:rgba(255,240,210,.08);border-radius:3px;overflow:hidden}',
    '.cc-kbar i{display:block;height:100%;background:#8cc56a}',
    '.cc-kbar i.low{background:#e9b955}',
    '.cc-kval{font-size:13px;color:#cbbfa8;width:52px;text-align:right;flex:none}',
    '.cc-tip{position:fixed;z-index:100000;pointer-events:none;max-width:300px;padding:6px 10px;background:#251d14;border:1px solid rgba(220,188,120,.35);border-top:2px solid #ffc83a;border-radius:6px;color:#efe4cc;font-size:12px;line-height:1.4;box-shadow:0 6px 18px rgba(0,0,0,.55)}',
    '.cc-panel{display:flex;flex-direction:column;gap:8px;margin-top:12px;font-size:12px;width:100%}',
    '.cc-panel:empty{display:none}',
    '.cc-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px}',
    '.cc-plan{color:#e9b955;text-align:center}',
    '.cc-panel .btn{padding:5px 14px;font-size:12px}',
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
    '.cc-wtitle{display:none}',
    '.cc-wcats,.cc-wfilters{display:flex;gap:4px;padding-right:8px}',
    '.cc-wfilters{flex-wrap:wrap;gap:6px}',
    '.cc-wcat{flex:1 1 0;min-width:0;height:46px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:0 2px;border:0;border-bottom:2px solid #ffc933;border-radius:8px;background:#2c251e;color:#d9cfc0;font:inherit;font-size:11px;cursor:pointer}',
    '.cc-wcat img{width:20px;height:20px}',
    '.cc-wcat span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.cc-wcat:hover,.cc-wchip:hover,.cc-wbtn:hover{background:#40372d}',
    '.cc-wcat.on{background:#51442f;color:#fff}',
    '.cc-wchip{border:0;border-radius:15px;height:30px;padding:0 12px;background:#2c251e;color:#d9cfc0;font:inherit;cursor:pointer}',
    '.cc-wchip b{margin-left:6px;color:#a9a196}',
    '.cc-wchip.on{background:#ffc933;color:#17110a}',
    '.cc-wchip.on b{color:#17110a}',
    '.cc-wfind{display:flex;align-items:center;gap:6px;height:32px;margin-right:8px;padding:0 6px;background:#0e0b09;border:1px solid #ffffff1c;border-radius:8px}',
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
    '.cc-ic{position:relative;width:54px;height:54px;box-sizing:border-box;border:2px solid #5a5650;border-radius:10px;background:#0f0c0a;cursor:pointer;contain:strict}',
    '.cc-ic:hover{background:#352d25}',
    '.cc-ic.k-now{border-color:#4f8e43}',
    '.cc-ic.k-via{border-color:#a87420}',
    '.cc-ic.k-short{border-color:#8f4337}',
    '.cc-ic.sel{background:#51442f;border-color:#fff}',
    '.cc-ici{position:absolute;left:5px;top:5px;width:40px;height:40px;object-fit:contain}',
    '.cc-ic.k-short .cc-ici{opacity:.6}',
    '.cc-ic.k-locked .cc-ici{opacity:.35}',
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
    '.cc-ic em{position:absolute;right:1px;bottom:1px;max-width:48px;padding:0 3px;border-radius:5px;background:#14161a;color:#fff;font-style:normal;font-size:11px;font-weight:700;line-height:14px;white-space:nowrap;overflow:hidden}',
    '.cc-ic em:empty{display:none}',
    '.cc-ic em.low{color:#ffc933}',
    '.cc-ic em.long{max-width:50px;padding:0 1px;font-size:9px;letter-spacing:-.5px}',
    '.cc-wtabs{grid-column:2;grid-row:1;display:flex;border-left:1px solid #ffffff1c;background:#17130f}',
    '.cc-wtab{flex:1;height:36px;border:0;border-bottom:2px solid transparent;background:transparent;color:#a9a196;font:inherit;font-weight:700;cursor:pointer}',
    '.cc-wtab:hover{color:#f4efe6}',
    '.cc-wtab.on{border-color:#ffc933;background:#2c251e;color:#f4efe6}',
    '.cc-wdet{grid-column:2;grid-row:2;min-height:0;border-left:1px solid #ffffff1c;background:#2c251e;display:flex;flex-direction:column;gap:7px;padding:12px 14px 0;overflow-y:auto;contain:content}',
    '.cc-whint{margin:auto;padding:20px 6px;color:#a9a196;text-align:center}',
    '.cc-wdtop{display:flex;align-items:flex-start;gap:12px}',
    '.cc-wplate{position:relative;width:76px;height:76px;flex:none;background:#0f0c0a;border-radius:14px}',
    '.cc-wplate img{position:absolute;left:8px;top:8px;width:60px;height:60px;object-fit:contain}',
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
    '.cc-wln img{width:26px;height:26px;flex:none;object-fit:contain}',
    '.cc-wln span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.cc-wln b.ok{color:#74d162}',
    '.cc-wln b.no{color:#ff6b57}',
    '.cc-wln small{margin-left:-7px;color:#a9a196}',
    '.cc-whow{padding-left:34px;color:#a9a196;font-size:12px}',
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
    '.cc-wqrow{flex:none;width:276px;display:flex;align-items:center;gap:6px;padding:0 6px;box-sizing:border-box;background:#2c251e;border:2px solid transparent;border-radius:10px}',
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

    box.textContent = target.getAttribute('data-slip-tip');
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

  function stepper(doc, value, onStep) {
    var box = el(doc, 'span', 'cc-stepper');

    box.appendChild(button(doc, 'cc-less', GLYPH.minus, say('oneLess'), function () { onStep(-1); }));
    box.appendChild(tip(el(doc, 'span', 'cc-val', String(value)), say('amountTip')));
    box.appendChild(button(doc, 'cc-more', '+', say('oneMore'), function () { onStep(1); }));

    return box;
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

  // say('shortN', 3) fills {0} with 3; a key the plugin's words lack falls back to English.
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

  function inFilter(filter, entry) {
    if (filter === 'kept') return keptFor(entry.recipe.recipeKey) > 0;

    if (filter === 'unlocked') return entry.kind !== 'locked';

    return filter === 'all' || filter === entry.kind;
  }

  function countGroups(entries) {
    var groups = {};

    entries.forEach(function (entry) {
      var group = groups[entry.group] || (groups[entry.group] = { size: 0, canMake: 0 });

      group.size += 1;
      if (entry.kind === 'now' || entry.kind === 'via') group.canMake += 1;
    });

    return groups;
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

  function statusLine(entry) {
    var r = entry.recipe;

    if (entry.kind === 'locked') return r.craftLockText || say('locked');

    if (entry.kind === 'now') return say('canMakeNow');

    if (entry.kind === 'via') return plain(view.marks[r.recipeKey]);

    var missing = entry.mats.filter(function (m) { return !m.hasEnough && (m.need || 0) > (m.have || 0); }).map(function (m) { return m.name + ' ' + (m.need - (m.have || 0)); });

    return missing.length ? say('shortOf', missing.join(say('itemSep'))) : say('cannotMake');
  }

  // Green when you own enough for the amount set, amber when the bench lists a recipe that makes it, red otherwise.
  function materialLook(m, amount, byKey) {
    if ((m.have || 0) >= (m.need || 0) * amount) return 'ok';

    var maker = m.sub ? byKey[m.sub] : null;

    return maker && !maker.craftLocked ? 'via' : 'no';
  }

  function amountFor(win, key) {
    return win.__ccUi.amounts[key] || 1;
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
  // game never draws its own panels smaller for the hub. The Workbench tab and the chain under the Craft button keep
  // the game's size. The page fits itself to the window again after each new zoom, or after the drop when one comes
  // during a drag.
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

  // The hub's two columns go after the game's list inside the bench panel, and the bench moves into the bag's
  // panel as a tab, so the bench grid and its Craft button keep working as before.
  function ensureLayout(win) {
    var doc = win.document;
    var panel = doc.querySelector('.combined-panel');

    if (!panel || !doc.querySelector('.workbench-section')) return false;

    ensureTabs(win);

    if (!doc.getElementById('cc-mid') || !doc.getElementById('cc-queue')) buildColumns(win, panel);

    takePlanButton(doc);

    return true;
  }

  function buildColumns(win, panel) {
    var doc = win.document;

    returnPlanButton(doc);
    removeById(doc, 'cc-mid');
    removeById(doc, 'cc-queue');
    panel.classList.add('cc-hub');
    if (panel.parentElement) panel.parentElement.classList.add('cc-wide');
    var mid = panel.appendChild(buildMid(win));
    var queue = panel.appendChild(buildQueue(win));
    var container = doc.querySelector('.ui-container') || panel;

    sizeColumn(win, mid, container);
    sizeColumn(win, queue, container);
  }

  // The game's furniture plan button (ToolTable_FurniturePlan.js) sits in the head of the recipe notes the hub hides,
  // and it is the only way to open the plan, so it moves to the hub's title. The game keeps a reference to the
  // button, so its label, count and click keep working wherever it is.
  function takePlanButton(doc) {
    var planButton = doc.querySelector('.fpx-entry');
    var title = doc.getElementById('cc-title');

    if (planButton && title && planButton.parentElement !== title) title.appendChild(planButton);
  }

  // Back before the notes' search button, where the game puts it, so it is never thrown away with the hub's column.
  function returnPlanButton(doc) {
    var planButton = doc.querySelector('.fpx-entry');
    var head = doc.querySelector('.notes-head');

    if (planButton && head && planButton.parentElement !== head) head.insertBefore(planButton, doc.getElementById('notes-search-btn'));
  }

  function removeById(doc, id) {
    var node = doc.getElementById(id);

    if (node) node.remove();
  }

  // ---------------------------------------------------------------- the bag panel's Workbench tab

  // The Workbench tab sits right after the bag's own tab. It is the hub's view, not one of the game's tabs: the game's
  // own tab stays as it was, so the bag view goes back to whichever of the bag, the drawer or a cabinet was open. Once
  // the hub has failed to draw on a page, the bench stays where the game put it there, so a hub that keeps failing
  // cannot move it back and forth at every try.
  function ensureTabs(win) {
    var doc = win.document;
    var bag = doc.querySelector('.backpack-panel');
    var bagTab = doc.getElementById('tab-bag');
    var bench = doc.querySelector('.workbench-section');

    if (!bag || !bagTab || !bench || win.__ccUi.isTabOff) return;

    var tab = doc.getElementById(BENCH_TAB) || addBenchTab(doc, bagTab);
    var label = benchTitle(bench);

    if (tab.textContent !== label) tab.textContent = label;
    if (bench.parentElement !== bag) bag.appendChild(bench);
    if (!bag.__ccWired) wireTabs(win, bag);

    bag.classList.add('cc-tabbed');
    applyView(win);
  }

  function addBenchTab(doc, bagTab) {
    var tab = el(doc, 'button', 'left-tab cc-tab');

    tab.id = BENCH_TAB;
    tab.type = 'button';
    bagTab.parentNode.insertBefore(tab, bagTab.nextSibling);

    return tab;
  }

  // The bench's own heading, in the game's language; the tab names the bench, so the heading itself is hidden.
  function benchTitle(bench) {
    var heading = bench.querySelector('h2');
    var text = heading ? heading.textContent.trim() : '';

    return text || say('workbench');
  }

  // Wired once on the panel, which the page never rebuilds; the game's cabinet tabs are rebuilt, so their clicks are
  // caught as they bubble up.
  function wireTabs(win, bag) {
    bag.__ccWired = true;
    bag.addEventListener('click', function (e) {
      var tab = e.target && e.target.closest ? e.target.closest('.left-tab') : null;

      if (tab) showView(win, tab.id === BENCH_TAB ? 'bench' : 'bag');
    });
    win.document.addEventListener('mousemove', function (e) { hoverSwitch(win, e); }, true);
  }

  function showView(win, next) {
    var ui = win.__ccUi;

    if (!ui || ui.view === next) return;

    ui.view = next;
    applyView(win);
    refit(win);
  }

  function applyView(win) {
    var doc = win.document;
    var bag = doc.querySelector('.backpack-panel');
    var tab = doc.getElementById(BENCH_TAB);

    if (!bag || !tab) return;

    var isBench = win.__ccUi.view === 'bench';

    bag.classList.toggle('cc-bench-view', isBench);
    tab.classList.toggle('active', isBench);
  }

  // While the game drags an item, resting on the Workbench tab, or on the game's open tab, switches to it, so an item
  // can be carried between the bag and the bench. The tabs are found by where they are, as the page's own tab drop
  // does, since the dragged item is under the pointer. A new move starts the wait again only on another tab.
  function hoverSwitch(win, e) {
    var ui = win.__ccUi;
    var target = isGameDragging(win) ? viewUnder(win.document, e.clientX, e.clientY) : null;

    if (ui.hover && ui.hover.view === target) return;

    var hover = target && target !== ui.view ? { view: target } : null;
    ui.hover = hover;

    if (!hover) return;

    setTimeout(function () {
      if (ui.hover !== hover) return;

      ui.hover = null;

      if (isGameDragging(win)) showView(win, hover.view);
    }, HOVER_SWITCH_MS);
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

  // Only the game's open tab leads back to the bag view. Its other tabs are left to the page's own drop-on-a-tab, and
  // opening one mid-drag would show it before the game has sent its items.
  function viewUnder(doc, x, y) {
    if (isUnder(doc.getElementById(BENCH_TAB), x, y)) return 'bench';

    var open = doc.querySelectorAll('.left-tab.active');

    for (var i = 0; i < open.length; i++) {
      if (open[i].id !== BENCH_TAB && isUnder(open[i], x, y)) return 'bag';
    }

    return null;
  }

  function isUnder(node, x, y) {
    var rect = node ? visibleRect(node) : null;

    return !!rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  }

  // The game's tab strip scrolls sideways; the part of a tab scrolled out of it does not count, as for the page's own
  // drop on a tab. null when nothing of the tab shows.
  function visibleRect(node) {
    var rect = node.getBoundingClientRect();
    var strip = node.closest ? node.closest('.left-tabs-scroll') : null;

    if (rect.width <= 0) return null;

    if (!strip) return rect;

    var box = strip.getBoundingClientRect();
    var left = Math.max(rect.left, box.left);
    var right = Math.min(rect.right, box.right);
    var top = Math.max(rect.top, box.top);
    var bottom = Math.min(rect.bottom, box.bottom);

    if (right <= left || bottom <= top) return null;

    return { left: left, right: right, top: top, bottom: bottom };
  }

  // The game's craft progress and its result are drawn over the bench, so the bench comes up when they do, for a craft
  // the player started; the queue's crafts leave the view alone. Only their coming up counts: a player who goes back to
  // the bag meanwhile stays there. During a drag the switch waits for the drop, and is dropped if the overlay has gone.
  function followCraftOverlay(win) {
    var ui = win.__ccUi;
    var overlay = win.document.getElementById('crafting-overlay');
    var isShown = !!overlay && overlay.style.display === 'flex';

    if (isShown && !ui.isOverlayShown) ui.isOverlayPending = ui.isOwnCraft;
    if (!isShown) ui.isOverlayPending = false;

    ui.isOverlayShown = isShown;

    // The icon wall goes back to the details once the result is closed.
    if (!isShown && win.__ccWall && win.__ccWall.isSideLent) showSide(win, win.__ccWall, 'details');

    if (!ui.isOverlayPending || isGameDragging(win)) return;

    ui.isOverlayPending = false;

    if (win.__ccWall) {
      var isLent = win.__ccWall.side !== 'bench';

      showSide(win, win.__ccWall, 'bench');
      win.__ccWall.isSideLent = isLent;

      return;
    }

    showView(win, 'bench');
  }

  // Puts the bench back in the game's panel, ahead of the game's recipe list, where the page has it.
  function untab(doc, panel) {
    var bag = doc.querySelector('.backpack-panel');
    var bench = doc.querySelector('.workbench-section');

    if (bag) bag.classList.remove('cc-tabbed', 'cc-bench-view');

    if (panel && bench && bench.parentElement !== panel) panel.insertBefore(bench, panel.querySelector('.notes-section'));
  }

  function buildMid(win) {
    var doc = win.document;
    var mid = el(doc, 'div', 'cc-col');
    var title = el(doc, 'div', 'cc-title');
    var count = el(doc, 'span', 'cc-dim');
    var search = el(doc, 'div', 'cc-search');
    var input = el(doc, 'input', 'cc-search-input');
    var clear = button(doc, 'cc-search-clear', GLYPH.cross, say('clearSearch'), function () {
      input.value = '';
      drawList(win, true);
      input.focus();
    });
    var filters = el(doc, 'div', 'cc-chips');
    var groups = slidingChipRow(doc, 'cc-groups');
    var list = el(doc, 'div', 'cc-list cc-scroll');

    mid.id = 'cc-mid';
    title.id = 'cc-title';
    count.id = 'cc-count';
    input.id = 'cc-search';
    filters.id = 'cc-filters';
    list.id = 'cc-list';
    input.type = 'text';
    input.placeholder = say('search');
    input.spellcheck = false;
    input.autocomplete = 'off';
    mid.addEventListener('mousedown', holdUntilReleased, true);
    input.addEventListener('focus', function () { sendFocus(win, true); });
    input.addEventListener('blur', function () { sendFocus(win, false); });
    input.addEventListener('input', function () { drawList(win, true); });
    input.addEventListener('keydown', function (e) {
      e.stopPropagation();

      // While the input method is open, Enter picks a word. Leaving the box then would turn it off.
      if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) input.blur();
    });
    title.appendChild(el(doc, 'span', null, say('recipes')));
    title.appendChild(count);
    search.appendChild(input);
    search.appendChild(clear);
    mid.appendChild(title);
    mid.appendChild(filters);
    mid.appendChild(search);
    mid.appendChild(groups);
    mid.appendChild(list);

    return mid;
  }

  // A row of chips that stays on one line, so however many groups there are they never push the list down; when it
  // holds more than fits, the mouse wheel over it scrolls it sideways, as the Quick Actions row does.
  function slidingChipRow(doc, id) {
    var row = el(doc, 'div', 'cc-chips cc-slide');

    row.id = id;
    row.addEventListener('wheel', function (e) { scrollSideways(row, e); }, { passive: false });

    return row;
  }

  // A row that fits leaves the wheel alone.
  function scrollSideways(row, e) {
    var room = row.scrollWidth - row.clientWidth;

    if (room <= 0) return;

    var delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;

    if (e.deltaMode === 1) delta *= WHEEL_LINE_PX;
    if (e.deltaMode === 2) delta *= row.clientWidth;

    e.preventDefault();
    row.scrollLeft = clamp(row.scrollLeft + delta, 0, room);
  }

  function buildQueue(win) {
    var doc = win.document;
    var column = el(doc, 'div', 'cc-col');
    var title = el(doc, 'div', 'cc-title');
    var outOfStamina = el(doc, 'div', 'cc-banner bad cc-outbar', say('outOfStamina'));
    var notes = el(doc, 'div', 'cc-notes');
    var tabs = el(doc, 'div', 'cc-chips cc-qtabs');
    var queuePane = el(doc, 'div', 'cc-pane');
    var list = el(doc, 'div', 'cc-qlist cc-scroll');
    var actions = el(doc, 'div', 'cc-actions');
    var keepPane = el(doc, 'div', 'cc-pane');
    var keeps = el(doc, 'div', 'cc-keeps cc-scroll');

    column.id = 'cc-queue';
    outOfStamina.id = 'cc-stamina-out';
    outOfStamina.style.display = 'none';
    notes.id = 'cc-notes';
    tabs.id = 'cc-qtabs';
    queuePane.id = 'cc-qpane';
    list.id = 'cc-qlist';
    actions.id = 'cc-actions';
    keepPane.id = 'cc-keepsect';
    keepPane.style.display = 'none';
    keeps.id = 'cc-keeps';
    column.addEventListener('mousedown', holdUntilReleased, true);
    list.addEventListener('mousemove', function (e) { dragOver(win, e.target); });
    title.appendChild(el(doc, 'span', null, say('craftQueue')));
    queuePane.appendChild(list);
    queuePane.appendChild(materialsSection(win));
    keepPane.appendChild(keeps);
    keepPane.appendChild(el(doc, 'div', 'cc-hint', say('keepInStockAside')));
    column.appendChild(title);
    column.appendChild(statBox(doc));
    column.appendChild(outOfStamina);
    column.appendChild(notes);
    column.appendChild(tabs);
    column.appendChild(queuePane);
    column.appendChild(keepPane);
    column.appendChild(actions);

    return column;
  }

  // The queue's state, the stamina the player has against what the queued orders take, and a meter of the two.
  function statBox(doc) {
    var box = el(doc, 'div', 'cc-stat');
    var pill = el(doc, 'span', 'cc-pill idle');
    var reading = el(doc, 'div', 'cc-sta');
    var line = el(doc, 'div', 'cc-sta-t');
    var stamina = el(doc, 'span', 'cc-stamina');
    var need = el(doc, 'span', 'cc-qneed');
    var meter = el(doc, 'div', 'cc-meter');

    box.id = 'cc-stat';
    pill.id = 'cc-pill';
    reading.id = 'cc-sta';
    stamina.id = 'cc-stamina';
    need.id = 'cc-qneed';
    tip(need, say('queueNeedsTip'));
    meter.id = 'cc-meter';
    reading.style.display = 'none';
    line.appendChild(stamina);
    line.appendChild(el(doc, 'span', 'cc-grow'));
    line.appendChild(need);
    meter.appendChild(el(doc, 'i'));
    meter.appendChild(el(doc, 'u'));
    meter.appendChild(el(doc, 'b'));
    reading.appendChild(line);
    reading.appendChild(meter);
    box.appendChild(pill);
    box.appendChild(reading);

    return box;
  }

  // Folded, the materials show only what is short; the header opens the full list of need against have.
  function materialsSection(win) {
    var doc = win.document;
    var box = el(doc, 'div', 'cc-sect');
    var head = el(doc, 'h4', 'cc-fold');
    var arrow = el(doc, 'span', 'cc-arrow', GLYPH.closed);
    var summary = el(doc, 'span', 'cc-dim');
    var shorts = el(doc, 'div', 'cc-shorts');
    var totals = el(doc, 'div', 'cc-totwrap cc-scroll');

    box.id = 'cc-matsect';
    head.id = 'cc-matfold';
    tip(head, say('materialsTip'));
    arrow.id = 'cc-matarrow';
    summary.id = 'cc-matsum';
    shorts.id = 'cc-shorts';
    totals.id = 'cc-totals';
    totals.style.display = 'none';
    head.addEventListener('click', function () {
      win.__ccUi.matsOpen = !win.__ccUi.matsOpen;
      drawQueue(win);
    });
    head.appendChild(arrow);
    head.appendChild(el(doc, 'span', null, say('materials')));
    head.appendChild(el(doc, 'span', 'cc-grow'));
    head.appendChild(summary);
    box.appendChild(head);
    box.appendChild(shorts);
    box.appendChild(totals);

    return box;
  }

  // The page zooms itself to fit the window from the size of its panels. The hub changes that size when it is added,
  // when the bag panel switches between the bag and the bench, and when the game shows or hides its recipe list, so
  // the page is asked to fit again then, and only then. Never during a drag, which works out where it is from the zoom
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

  // ---------------------------------------------------------------- recipe list

  // isNewView: the search, filter or group changed, so the list starts again from the top; any other redraw keeps
  // where the player had scrolled to.
  function drawList(win, isNewView) {
    var doc = win.document;
    var list = doc.getElementById('cc-list');
    var input = doc.getElementById('cc-search');

    if (!list || !input) return;

    var ui = win.__ccUi;
    var typed = input.value.trim();
    var entries = entriesOf(win, lower(typed));
    var metas = pageValue(win, 'NOTE_CAT_META') || [];
    var groups = countGroups(entries);
    var scrollTop = isNewView ? 0 : list.scrollTop;

    if (ui.filter === 'kept' && !view.keep.on) ui.filter = 'all';
    if (ui.group !== ALL_GROUPS && !groups[ui.group]) ui.group = ALL_GROUPS;

    var shown = entries.filter(function (entry) {
      return entry.hits !== null && inFilter(ui.filter, entry) && (ui.group === ALL_GROUPS || entry.group === ui.group);
    });
    var isFlat = typed !== '' || ui.group !== ALL_GROUPS;
    var drawn = cardsOf(list);

    drawFilters(win, entries);
    drawGroups(win, metas, groups);
    doc.getElementById('cc-count').textContent = say('countOf', shown.length, entries.length);
    list.innerHTML = '';

    if (shown.length) drawCards(win, list, metas, shown, groups, isFlat, drawn);
    else list.appendChild(el(doc, 'div', 'cc-empty', typed ? say('noMatch', typed) : say('noRecipes')));

    list.scrollTop = scrollTop;
    list.__ccKey = listKey(win);
  }

  // The game and the plugin redraw the list only when something it shows from them changed. The player's own search,
  // filter, group and amounts draw it straight away (drawList), and the recipe on the bench is marked in place.
  function drawListIfChanged(win) {
    var list = win.document.getElementById('cc-list');

    if (list && list.__ccKey !== listKey(win)) drawList(win, false);
  }

  function listKey(win) {
    var metas = pageValue(win, 'NOTE_CAT_META') || [];
    var collapsed = pageValue(win, 'collapsedCats');
    var groupNames = metas.map(function (meta) { return groupName(win, meta); });

    return JSON.stringify([
      win.__ccUi.recipeVersion,
      groupNames,
      collapsed ? Array.from(collapsed) : null,
      view.marks,
      view.keep.on,
      view.keep.byKey,
      view.yields,
      view.takesUnits,
      view.dyes,
      staminaCosts()
    ]);
  }

  function markSelected(win) {
    var list = win.document.getElementById('cc-list');
    var cards = list ? list.querySelectorAll('.cc-card') : [];

    Array.prototype.forEach.call(cards, markCard);
  }

  function markCard(card) {
    var isSelected = card.getAttribute('data-pick') === selectedKey;

    if (card.classList.contains('cc-sel') !== isSelected) card.classList.toggle('cc-sel', isSelected);
  }

  function drawFilters(win, entries) {
    var doc = win.document;
    var row = doc.getElementById('cc-filters');
    var ui = win.__ccUi;

    row.innerHTML = '';
    FILTERS.forEach(function (filter) {
      if (filter.id === 'kept' && !view.keep.on) return;

      var count = entries.filter(function (entry) { return inFilter(filter.id, entry); }).length;

      row.appendChild(chip(doc, say(filter.label), count, ui.filter === filter.id, function () {
        ui.filter = filter.id;
        drawList(win, true);
      }));
    });
  }

  // "All groups", then each of the game's groups that has recipes, with how many of them you can make.
  function drawGroups(win, metas, groups) {
    var doc = win.document;
    var row = doc.getElementById('cc-groups');
    var ui = win.__ccUi;

    refillRow(row, function () {
      row.appendChild(chip(doc, say('allGroups'), null, ui.group === ALL_GROUPS, function () {
        ui.group = ALL_GROUPS;
        drawList(win, true);
      }));
      metas.forEach(function (meta) {
        if (!groups[meta.id]) return;

        row.appendChild(chip(doc, groupName(win, meta), groups[meta.id].canMake, ui.group === meta.id, function () {
          ui.group = ui.group === meta.id ? ALL_GROUPS : meta.id;
          drawList(win, true);
        }));
      });
    });
  }

  // Draws a chip row again where the player had scrolled it to, so picking a chip near its far end does not throw the
  // row back to its start.
  function refillRow(row, fill) {
    var scrollLeft = row.scrollLeft;

    row.innerHTML = '';
    fill();
    row.scrollLeft = scrollLeft;
  }

  function chip(doc, label, count, isOn, onClick) {
    var node = button(doc, 'cc-fchip' + (isOn ? ' on' : ''), label + ' ', '', onClick);

    if (count !== null) node.appendChild(el(doc, 'span', 'n' + (count ? '' : ' z'), String(count)));

    return node;
  }

  // In the game's group order. Flat (no headers) while searching or showing one group, as the game's search is.
  function drawCards(win, list, metas, shown, groups, isFlat, drawn) {
    var collapsed = isFlat ? null : pageValue(win, 'collapsedCats');
    var byKey = {};

    recipesOf(win).forEach(function (r) { byKey[r.recipeKey] = r; });
    metas.forEach(function (meta) {
      var members = shown.filter(function (entry) { return entry.group === meta.id; });
      var isOpen = !(collapsed && collapsed.has(meta.id));

      if (!members.length) return;

      if (!isFlat) list.appendChild(groupHeader(win, meta, groups[meta.id], isOpen));

      if (isOpen) lockedLast(members).forEach(function (entry) { list.appendChild(cardFor(win, entry, byKey, drawn)); });
    });
  }

  // The cards in the list by recipe key, so a redraw can put back the ones that show the same as before.
  function cardsOf(list) {
    var cards = {};

    Array.prototype.forEach.call(list.children, function (node) {
      if (node.__ccCardKey) cards[node.getAttribute('data-key')] = node;
    });

    return cards;
  }

  // The card drawn last time for this recipe when nothing on it changed, else a new one: a craft changes the counts of
  // a few recipes, and building every card again for it made the list slow.
  function cardFor(win, entry, byKey, drawn) {
    var key = cardKey(win, entry, byKey);
    var old = hasOwn(drawn, entry.recipe.recipeKey) ? drawn[entry.recipe.recipeKey] : null;
    var node = old && old.__ccCardKey === key ? old : card(win, entry, byKey);

    node.__ccCardKey = key;
    markCard(node);

    return node;
  }

  // Everything card() shows that can change under it. Which card is on the bench is left out: that is marked in place.
  function cardKey(win, entry, byKey) {
    var r = entry.recipe;
    var plainKey = r.recipeKey;
    var key = colorKeyFor(win, plainKey);
    var amount = amountFor(win, plainKey);
    var mats = entry.mats.map(function (m) { return [m.icon, m.name, m.need, m.have, materialLook(m, amount, byKey)]; });

    // A word of the current language goes in the key, so a language change draws every card again.
    return say('recipes') + JSON.stringify([key, entry.kind, r.name, r.icon, !!r.isNew, statusLine(entry), amount, entry.hits,
      mats, dyesOf(plainKey), staminaCost(key), yieldOf(key), !!view.keep.on, keptFor(key)]);
  }

  function groupHeader(win, meta, counts, isOpen) {
    var doc = win.document;
    var header = el(doc, 'div', 'cc-ghead' + (isOpen ? ' open' : ''));

    header.setAttribute('data-group', meta.id);
    header.appendChild(el(doc, 'span', 'cc-arrow', isOpen ? GLYPH.open : GLYPH.closed));
    header.appendChild(el(doc, 'span', null, groupName(win, meta)));
    header.appendChild(el(doc, 'span', 'cc-gline'));
    header.appendChild(el(doc, 'span', 'cc-gcount', say('canMakeCount', counts.canMake, counts.size)));
    header.addEventListener('click', function () { toggleGroup(win, meta.id); });

    return header;
  }

  // Collapses through the page's own set and sends what its own headers send, so the game saves the choice as before.
  function toggleGroup(win, id) {
    var collapsed = pageValue(win, 'collapsedCats');

    if (!collapsed) return;

    var isNowCollapsed = !collapsed.has(id);

    if (isNowCollapsed) collapsed.add(id);
    else collapsed.delete(id);

    send(win, 'NOTE_CAT_TOGGLE', { cat: id, collapsed: isNowCollapsed });
    drawList(win, false);
  }

  // The name has the line beside the icon to itself and wraps rather than being cut short, with the status line under
  // it. The materials take a row of their own across the card, and the bottom row holds the stamina one craft takes,
  // the keep bell, the amount and Add.
  function card(win, entry, byKey) {
    var doc = win.document;
    var r = entry.recipe;
    var plainKey = r.recipeKey;
    var colors = dyesOf(plainKey);
    var key = colorKeyFor(win, plainKey);
    var amount = amountFor(win, plainKey);
    var isLocked = entry.kind === 'locked';
    var node = el(doc, 'div', 'cc-card cc-k-' + entry.kind + (key === selectedKey ? ' cc-sel' : ''));
    var icon = el(doc, 'div', 'cc-card-ic');
    var head = el(doc, 'div', 'cc-card-head');
    var color = colors.filter(function (d) { return d.key === key; })[0];
    var name = el(doc, 'div', 'cc-card-name', (r.name || plainKey) + (color ? ' (' + color.color + ')' : ''));
    var status = statusLine(entry);
    var line = el(doc, 'div', 'cc-card-st cc-st-' + entry.kind, status);
    var foot = el(doc, 'div', 'cc-card-foot');
    var mats = el(doc, 'div', 'cc-mats');
    var cost = staminaCost(key);
    var costNode;

    node.setAttribute('data-key', plainKey);
    node.setAttribute('data-pick', key);
    itemTip(icon, r.name);
    itemTip(name, r.name);
    icon.appendChild(picture(doc, r.icon));
    if (yieldOf(key) > 1) icon.appendChild(el(doc, 'span', 'cc-yield', 'x' + yieldOf(key)));
    if (r.isNew) name.appendChild(el(doc, 'span', 'cc-new', 'NEW'));
    tip(line, status);
    head.appendChild(name);
    head.appendChild(line);
    entry.mats.forEach(function (m) { mats.appendChild(materialChip(doc, m, amount, byKey, entry.hits)); });

    if (cost !== null) {
      costNode = el(doc, 'span', 'cc-cost', String(cost));
      tip(costNode, say('staminaCost', cost));
      foot.appendChild(costNode);
    }

    foot.appendChild(el(doc, 'span', 'cc-grow'));
    if (view.keep.on) foot.appendChild(keepButton(doc, key, isLocked));
    foot.appendChild(stepper(doc, amount, function (step) {
      win.__ccUi.amounts[plainKey] = clamp(amount + step, 1, MAX_AMOUNT);
      drawList(win, false);
    }));
    foot.appendChild(button(doc, 'cc-add', say('add'), say('addTip'), function () {
      post('add|' + encodeURIComponent(key) + '|' + amount);
    }, isLocked));
    node.appendChild(icon);
    node.appendChild(head);
    node.appendChild(mats);
    if (colors.length) node.appendChild(swatches(win, plainKey, colors, key));
    node.appendChild(foot);
    icon.addEventListener('click', function () { pickRecipe(win, key, isLocked); });
    name.addEventListener('click', function () { pickRecipe(win, key, isLocked); });

    return node;
  }

  // The colors the plugin found for a dyeable recipe, each with the key of its colored recipe.
  function dyesOf(plainKey) {
    var dyes = hasOwn(view.dyes, plainKey) ? view.dyes[plainKey] : null;

    return Array.isArray(dyes) ? dyes.filter(function (d) { return d && d.key; }) : [];
  }

  // The recipe the card adds, keeps and lays on the bench: the color picked on it, or the plain recipe. A pick whose
  // color the bench no longer offers falls back to plain.
  function colorKeyFor(win, plainKey) {
    var picked = win.__ccUi.colors[plainKey];
    var isOffered = dyesOf(plainKey).some(function (d) { return d.key === picked; });

    return picked && isOffered ? picked : plainKey;
  }

  // The plain choice first, then a dot per color as the game's dye bar shows them, each with the dye on hand. Picking
  // only changes the card, so the bench is not swapped under a run.
  function swatches(win, plainKey, colors, pickedKey) {
    var doc = win.document;
    var row = el(doc, 'div', 'cc-dyes');
    var plainDot = button(doc, 'cc-dye plain' + (pickedKey === plainKey ? ' on' : ''), null, say('plainTip'), function () { pickColor(win, plainKey, null); });

    row.appendChild(plainDot);
    colors.forEach(function (d) {
      var isShort = (d.have || 0) < (d.need || 1);
      var dot = button(doc, 'cc-dye' + (d.key === pickedKey ? ' on' : '') + (isShort ? ' out' : ''), null, say('dyeTip', d.color, d.need || 1, d.have || 0), function () {
        pickColor(win, plainKey, d.key);
      });

      if (HEX.test(d.hex || '')) dot.style.background = d.hex;
      dot.setAttribute('data-key', d.key);
      dot.appendChild(el(doc, 'em', null, String(d.have || 0)));
      row.appendChild(dot);
    });

    return row;
  }

  function pickColor(win, plainKey, colorKey) {
    if (colorKey) win.__ccUi.colors[plainKey] = colorKey;
    else delete win.__ccUi.colors[plainKey];

    drawList(win, false);
  }

  // The card's picture and name lay its recipe on the bench, as a click on the game's row does; the rest of the
  // card is for setting it up, so a missed click on the amount does not swap the bench. Never while a queue run holds
  // the bench: a recipe laid between the queue's own pick and its craft would be crafted in its place.
  function pickRecipe(win, key, isLocked) {
    if (isLocked || view.running) return;

    send(win, 'RECIPE_CLICK', { recipeKey: key });
  }

  function materialChip(doc, m, amount, byKey, hits) {
    var isHit = hits.indexOf(m.name) >= 0;
    var node = el(doc, 'span', 'cc-mat ' + materialLook(m, amount, byKey) + (isHit ? ' hit' : ''));

    itemTip(node, m.name);
    node.appendChild(picture(doc, m.icon));
    node.appendChild(el(doc, 'b', null, String((m.need || 0) * amount)));
    node.appendChild(el(doc, 'small', null, '/' + (m.have || 0)));

    return node;
  }

  // A bell, with the count kept on it once the recipe is kept.
  function keepButton(doc, key, isLocked) {
    var kept = keptFor(key);
    var title = kept ? say('keepStopTip') : say('keepTip', DEFAULT_KEEP);
    var bell = button(doc, 'cc-pin' + (kept ? ' on' : ''), null, title, function () {
      post('keep|' + encodeURIComponent(key) + '|' + (kept ? 0 : DEFAULT_KEEP));
    }, isLocked);

    bell.appendChild(el(doc, 'i'));
    if (kept) bell.appendChild(el(doc, 'em', null, String(kept)));

    return bell;
  }

  // ---------------------------------------------------------------- queue column

  // Each part is filled again only when what it shows changed, so the plugin's frequent views cost the page little and
  // the queue keeps where it was scrolled to.
  function drawQueue(win) {
    var doc = win.document;
    var list = doc.getElementById('cc-qlist');

    if (!list) return;

    var ui = win.__ccUi;
    var version = ui.recipeVersion;
    var icons = iconsOf(win);
    var targets = view.keep.targets || [];

    if (!view.keep.on) ui.queueTab = 'queue';

    drawPill(doc);
    drawStamina(doc);
    redraw(doc.getElementById('cc-notes'), [view.running, view.paused, view.headsUp, view.status], function () { drawNotes(doc); });
    redraw(doc.getElementById('cc-qtabs'), [ui.queueTab, view.queue.length, view.keep.on, targets.length], function () { drawTabs(win); });
    setDisplay(doc.getElementById('cc-qpane'), ui.queueTab === 'queue');
    setDisplay(doc.getElementById('cc-keepsect'), ui.queueTab === 'keep');
    redraw(list, [view.queue, view.running, view.paused, view.activeId, view.yields, staminaCosts(), version], function () { drawOrders(win, list, icons); });
    redraw(doc.getElementById('cc-matsect'), [view.totals, view.queue.length, ui.matsOpen, version], function () { drawMaterials(doc, icons, ui.matsOpen); });
    redraw(doc.getElementById('cc-actions'), [view.running, view.queue], function () { drawActions(doc); });
    redraw(doc.getElementById('cc-keeps'), [view.keep, version], function () { drawKeeps(doc, icons); });
  }

  function setDisplay(node, isShown) {
    var display = isShown ? '' : 'none';

    if (node && node.style.display !== display) node.style.display = display;
  }

  function setStyle(node, name, value) {
    if (node.style[name] !== value) node.style[name] = value;
  }

  // Queue and Keep in stock, as tabs over the same space; with keeping off there is only the queue, and no tabs.
  function drawTabs(win) {
    var doc = win.document;
    var row = doc.getElementById('cc-qtabs');
    var ui = win.__ccUi;

    row.innerHTML = '';
    setDisplay(row, view.keep.on);

    if (!view.keep.on) return;

    [['queue', say('queueTab'), view.queue.length], ['keep', say('keepInStock'), (view.keep.targets || []).length]].forEach(function (tab) {
      row.appendChild(chip(doc, tab[1], tab[2], ui.queueTab === tab[0], function () {
        ui.queueTab = tab[0];
        drawQueue(win);
      }));
    });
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

  function drawOrders(win, list, icons) {
    var doc = win.document;
    var scrollTop = list.scrollTop;

    list.innerHTML = '';
    view.queue.forEach(function (order, index) { list.appendChild(queueRow(win, icons, order, index)); });

    if (!view.queue.length) list.appendChild(el(doc, 'div', 'cc-empty', say('queueEmptyHint')));

    list.scrollTop = scrollTop;
  }

  // Pictures for the queue column, from the recipe data the page already holds: a recipe's icon by its key, and an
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

  function drawPill(doc) {
    var pill = doc.getElementById('cc-pill');
    var state = view.paused ? 'paused' : view.running ? 'running' : 'idle';

    setClass(pill, 'cc-pill ' + state);
    setText(pill, say({ idle: 'idle', running: 'crafting', paused: 'paused' }[state]));
  }

  // The stamina the player has, beside the queue's state, against what the queued orders take, and a bar across the
  // column once it has run out; the readout then turns into a warning too, in words as well as colour.
  function drawStamina(doc) {
    var readout = doc.getElementById('cc-stamina');
    var bar = doc.getElementById('cc-stamina-out');

    if (!readout || !bar) return;

    var stamina = staminaOf();
    var isOut = !!stamina && stamina.out === true;
    var have = stamina && typeof stamina.have === 'number' ? say('staminaHave', stamina.have) : '';
    var needed = stamina ? queueStamina() : null;
    var need = doc.getElementById('cc-qneed');

    setText(readout, isOut ? say('staminaOut', have || say('stamina')) : have);
    setClass(readout, 'cc-stamina' + (isOut ? ' cc-warn' : ''));
    setDisplay(bar, isOut);
    setDisplay(doc.getElementById('cc-sta'), !!stamina);
    setText(need, needed === null ? '' : say('queueNeeds', needed));
    setDisplay(need, needed !== null);
    drawMeter(doc.getElementById('cc-meter'), stamina && typeof stamina.have === 'number' ? stamina.have : 0, needed || 0, isOut);
  }

  // Green is the stamina the player has; the stripes are the part of it the queue takes, and red is what the queue
  // takes beyond it. The meter spans whichever of the two is larger.
  function drawMeter(meter, have, needed, isOut) {
    var scale = Math.max(have, needed, 1);
    var used = Math.min(needed, have);
    var parts = meter.children;

    setClass(meter, 'cc-meter' + (isOut ? ' out' : ''));
    setStyle(parts[0], 'width', share(have, scale));
    setStyle(parts[1], 'left', share(have - used, scale));
    setStyle(parts[1], 'width', share(used, scale));
    setStyle(parts[2], 'left', share(have, scale));
    setStyle(parts[2], 'width', share(Math.max(0, needed - have), scale));
  }

  function share(part, whole) {
    return Math.round(part * 1000 / whole) / 10 + '%';
  }

  // While paused the status is the run's own word on where it carries on, or why a button was refused, so it is shown
  // as the banner rather than a fixed line that could contradict it.
  function drawNotes(doc) {
    var notes = doc.getElementById('cc-notes');

    notes.innerHTML = '';

    if (!view.running && view.headsUp) notes.appendChild(el(doc, 'div', 'cc-banner bad', view.headsUp));

    if (view.status) notes.appendChild(el(doc, 'div', view.paused ? 'cc-banner' : 'cc-hint', view.status));
  }

  function queueRow(win, icons, order, index) {
    var doc = win.document;
    var look = STATE_LOOK[order.state] || '';
    var isActive = view.running && order.id === view.activeId;
    var crafts = order.crafts;
    var row = el(doc, 'div', 'cc-qrow' + (order.topUp ? ' topup' : '') + (isActive ? ' active' : '') + (look === 'short' ? ' short' : ''));
    var handle = el(doc, 'span', 'cc-handle', GLYPH.handle);
    var main = el(doc, 'div', 'cc-qmain');
    var name = el(doc, 'div', 'cc-qname', order.name);
    var sub = el(doc, 'div', 'cc-qsub', craftsLine(order));
    var cost = staminaCost(order.key);
    var costNode = cost === null ? null : el(doc, 'span', 'cc-qcost', String(cost * crafts));

    row.setAttribute('data-index', index);
    itemTip(name, order.name);
    tip(handle, say('dragTip'));
    handle.addEventListener('mousedown', function (e) {
      e.preventDefault();
      startDrag(win, row, order.id, index);
    });

    if (costNode) {
      tip(costNode, say('staminaCost', cost * crafts));
      sub.appendChild(costNode);
    }
    if (order.topUp) sub.appendChild(el(doc, 'span', 'cc-tag', say('topUp')));
    main.appendChild(name);
    main.appendChild(sub);
    if (look) main.appendChild(el(doc, 'div', 'cc-qst cc-st-' + look, order.state === 'ready' ? say('ready') : order.note));
    if (isActive) main.appendChild(progressBar(win));
    row.appendChild(handle);
    row.appendChild(itemTip(picture(doc, icons.byKey[order.key], 'cc-qic'), order.name));
    row.appendChild(main);
    // Counts from the last amount asked for, so a second click before the plugin's answer redraws the row still adds.
    row.appendChild(stepper(doc, crafts, function (step) {
      if (crafts + step < 1) return;

      crafts += step;
      post('amount|' + order.id + '|' + crafts);
      awaitAnswer(row.parentElement);
    }));
    row.appendChild(button(doc, 'cc-x', GLYPH.cross, say('removeTip'), function () { post('remove|' + order.id); }));

    return row;
  }

  // The rows count ahead of the view until the plugin answers. Its answer redraws them even when it turns the change
  // down and so sends the same view again, which puts the count back to what the queue holds.
  function awaitAnswer(rows) {
    lastViewText = '';

    if (rows) rows.__ccKey = null;
  }

  function craftsLine(order) {
    var each = yieldOf(order.key);

    return each > 1 ? say('craftMakes', order.crafts, order.crafts * each) : say('craft', order.crafts);
  }

  // The running order's bar follows the game's craft progress bar; the poll keeps it in step.
  function progressBar(win) {
    var doc = win.document;
    var bar = el(doc, 'div', 'cc-prog' + (view.paused ? ' paused' : ''));
    var fill = el(doc, 'i');

    fill.id = 'cc-prog';
    fill.style.transform = gameProgress(win);
    bar.appendChild(fill);

    return bar;
  }

  function gameProgress(win) {
    var game = win.document.getElementById('craft-progress');

    return game && game.style.transform ? game.style.transform : 'scaleX(0)';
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

  function mirrorProgress(win) {
    var fill = win.document.getElementById('cc-prog');
    var progress = gameProgress(win);

    if (fill && fill.style.transform !== progress) fill.style.transform = progress;
  }

  // Folded, the materials are a one-line count of what is short, with a chip for each short item; open, the full table.
  function drawMaterials(doc, icons, isOpen) {
    var totals = view.totals;
    var short = totals.filter(function (total) { return total.short; });
    var shorts = doc.getElementById('cc-shorts');
    var summary = '';

    setText(doc.getElementById('cc-matarrow'), isOpen ? GLYPH.open : GLYPH.closed);

    if (totals.length) {
      summary = (short.length ? say('shortCount', short.length) : say('allCovered')) + ' ' + String.fromCharCode(0xb7) + ' ' + (isOpen ? say('materialsAside') : say('showAll', totals.length)); // text-rules: a middle dot reads fine in Chinese too
    }

    setText(doc.getElementById('cc-matsum'), summary);
    shorts.innerHTML = '';

    if (!isOpen) {
      short.forEach(function (total) {
        var item = el(doc, 'span', 'cc-short');

        item.appendChild(picture(doc, icons.byName[total.name]));
        item.appendChild(el(doc, 'span', null, say('shortItem', total.name, total.short)));
        shorts.appendChild(item);
      });
    }

    setDisplay(doc.getElementById('cc-totals'), isOpen || !totals.length);
    drawTotals(doc, icons);
  }

  function drawTotals(doc, icons) {
    var box = doc.getElementById('cc-totals');
    var table = el(doc, 'table', 'cc-tot');

    box.innerHTML = '';

    if (!view.totals.length) {
      box.appendChild(el(doc, 'div', 'cc-hint', view.queue.length ? say('noMaterials') : say('nothingQueued')));

      return;
    }

    view.totals.forEach(function (total) {
      var row = el(doc, 'tr', total.short ? 'no' : null);
      var name = el(doc, 'td');

      name.appendChild(picture(doc, icons.byName[total.name]));
      name.appendChild(el(doc, 'span', null, total.name));
      row.appendChild(name);
      row.appendChild(el(doc, 'td', 'r', String(total.need)));
      row.appendChild(el(doc, 'td', 'r', String(total.have)));
      row.appendChild(el(doc, 'td', total.short ? 'r' : 'r cc-st-now', total.short ? say('shortN', total.short) : say('enough')));
      table.appendChild(row);
    });
    box.appendChild(table);
  }

  function drawActions(doc) {
    var bar = doc.getElementById('cc-actions');
    var orders = view.queue.length;
    var crafts = view.queue.reduce(function (sum, order) { return sum + order.crafts; }, 0);

    bar.innerHTML = '';

    if (view.running) {
      bar.appendChild(el(doc, 'span', 'cc-dim', say('craftingNow')));
      bar.appendChild(button(doc, 'cc-stop', say('stop'), say('stopTip'), function () { post('stop'); }));

      return;
    }

    bar.appendChild(el(doc, 'span', 'cc-dim', orders ? say('orderSummary', say('order', orders), say('craft', crafts)) : say('queueIsEmpty')));
    bar.appendChild(button(doc, 'cc-btn cc-clear', say('clear'), say('clearTip'), function () { post('clear'); }, !orders));
    bar.appendChild(button(doc, 'cc-go', say('craftQueue'), say('craftQueueTip'), function () { post('start'); }, !orders));
  }

  function drawKeeps(doc, icons) {
    var box = doc.getElementById('cc-keeps');
    var targets = view.keep.targets || [];

    box.innerHTML = '';

    if (!targets.length) box.appendChild(el(doc, 'div', 'cc-hint', say('nothingKept')));

    targets.forEach(function (target) { box.appendChild(keepRow(doc, icons, target)); });
  }

  // have is null when the game's items could not be counted; the bar then stays empty rather than guess.
  function keepRow(doc, icons, target) {
    var row = el(doc, 'div', 'cc-keep');
    var bar = el(doc, 'div', 'cc-kbar');
    var isCounted = typeof target.have === 'number';
    var percent = isCounted ? Math.min(100, Math.round(target.have * 100 / Math.max(1, target.count))) : 0;
    var fill = el(doc, 'i', percent < 100 ? 'low' : null);

    fill.style.width = percent + '%';
    bar.appendChild(fill);
    row.setAttribute('data-item', target.item);
    row.appendChild(picture(doc, icons.byKey[target.key]));
    row.appendChild(el(doc, 'span', 'cc-kname', target.name));
    row.appendChild(bar);
    row.appendChild(el(doc, 'span', 'cc-kval', (isCounted ? target.have : '?') + ' / ' + target.count));
    row.appendChild(stepper(doc, target.count, function (step) {
      var count = clamp(target.count + step, 1, MAX_KEEP);

      if (count !== target.count) post('keep|' + encodeURIComponent(target.key) + '|' + count);
    }));
    row.appendChild(button(doc, 'cc-x', GLYPH.cross, say('unkeepTip', target.name), function () { post('unkeep|' + target.item); }));

    return row;
  }

  // ---------------------------------------------------------------- reordering by drag

  // Drags by mouse events rather than the browser's drag and drop, so the bag's own drag handling never sees them.
  function startDrag(win, row, id, from) {
    win.__ccUi.drag = { id: id, from: from, to: from };
    row.classList.add('drag');
    win.document.addEventListener('mouseup', function () { finishDrag(win); }, { capture: true, once: true });
  }

  function dragOver(win, target) {
    var drag = win.__ccUi.drag;
    var row = drag && target && target.closest ? target.closest('.cc-qrow') : null;

    if (!row) return;

    drag.to = parseInt(row.getAttribute('data-index'), 10);
    Array.prototype.forEach.call(row.parentElement.children, function (other) {
      other.classList.toggle('drop', other === row && drag.to !== drag.from);
    });
  }

  // The order is moved by its id, so a drop still moves the order that was picked up if the queue changed meanwhile.
  function finishDrag(win) {
    var drag = endDrag(win);

    if (drag && !isNaN(drag.to) && drag.to !== drag.from) post('move|' + drag.id + '|' + drag.to);
  }

  // Lets go of the drag without moving anything; returns the drag that was let go of.
  function endDrag(win) {
    var drag = win.__ccUi.drag;
    var list = win.document.getElementById('cc-qlist');

    win.__ccUi.drag = null;

    if (list) {
      Array.prototype.forEach.call(list.children, function (row) {
        row.classList.remove('drag');
        row.classList.remove('drop');
      });
    }

    return drag;
  }

  // A mouse let go of outside the page is never heard here, so leaving the page, or the page losing focus, ends the
  // drag; otherwise the next release anywhere on the page would drop the order there.
  function wireDragGuards(win) {
    win.addEventListener('blur', function () { endDrag(win); });
    win.document.addEventListener('mouseout', function (e) {
      if (!e.relatedTarget) endDrag(win);
    });
  }

  // ---------------------------------------------------------------- the line under the bench's Craft button

  function drawChain(win) {
    var doc = win.document;
    var controls = doc.querySelector('.craft-controls');

    if (!controls) return;

    var panel = doc.getElementById('cc-panel');

    if (!panel || panel.previousElementSibling !== controls) {
      if (panel) panel.remove();

      panel = el(doc, 'div', 'cc-panel');
      panel.id = 'cc-panel';
      panel.addEventListener('mousedown', holdUntilReleased, true);
      controls.parentNode.insertBefore(panel, controls.nextSibling);
    }

    var key = selectedKey;
    var plan = key && view.marks[key];

    redraw(panel, [key, plan || ''], function () { fillChain(win, panel, key, plan); });
  }

  // The amount is the one set on the recipe's card, read at the click. The bench's own quantity box cannot carry it:
  // the page holds that to what the bag's parts make now, which is 1 for a recipe whose parts are still to be made.
  function fillChain(win, panel, key, plan) {
    var doc = win.document;

    panel.innerHTML = '';

    if (!plan) return;

    var actions = el(doc, 'div', 'cc-row');

    actions.appendChild(button(doc, 'btn', say('craftChain'), say('craftChainTip'), function () {
      post('chain|' + encodeURIComponent(key) + '|' + amountFor(win, key));
    }));
    panel.appendChild(el(doc, 'div', 'cc-plan', plain(plan)));
    panel.appendChild(actions);
  }

  // ---------------------------------------------------------------- the icon wall ([Screen] NewLayout)

  // The new screen, shown while the plugin sends a wall in its view: every recipe as a small tile grouped by category,
  // the picked recipe's details beside them, the queue along the bottom and the bench always in view. The game's
  // recipe list stays in the page, hidden and still fed, so turning the setting off brings the old screen back.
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
  var STATE_MARK = { now: String.fromCharCode(0x2713), via: '+', short: GLYPH.cross, locked: '' };
  var STAR = String.fromCharCode(0x2605);
  // The pages showing the wall, so the one listener on the root page for the bag column reaches each of them.
  var walls = [];

  function renderWall(win) {
    try {
      // The game can rebuild its page under the wall; the wall is then put up again from scratch.
      if (win.__ccWall && !win.__ccWall.root.isConnected) leaveWall(win);
      if (!win.__ccWall) enterWall(win);

      takePlanButton(win.document);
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

    if (doc.getElementById('cc-mid') || doc.getElementById(BENCH_TAB) || panel.classList.contains('cc-hub')) removeHub(win);

    var wall = {
      win: win,
      root: null,
      list: null,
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
    listen(wall, root, 'keydown', function (e) { wallKey(e); });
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
    ['details', 'bench'].forEach(function (view) {
      wall.sideTabs.appendChild(actionButton(doc, 'cc-wtab', null, 'side')).setAttribute('data-side', view);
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
    var title = el(doc, 'div', 'cc-wtitle');
    var find = el(doc, 'div', 'cc-wfind');
    var input = el(doc, 'input');
    var bagLine = el(doc, 'div', 'cc-wbag');

    column.id = 'cc-wall';
    title.id = 'cc-title';
    wall.titleWord = title.appendChild(el(doc, 'span'));
    wall.count = title.appendChild(el(doc, 'span', 'cc-wcount'));
    wall.catRow = column.appendChild(el(doc, 'div', 'cc-wcats'));
    wall.filterRow = column.appendChild(el(doc, 'div', 'cc-wfilters'));
    column.insertBefore(title, wall.catRow);
    input.id = 'cc-wsearch';
    input.type = 'text';
    input.spellcheck = false;
    input.autocomplete = 'off';
    wall.search = find.appendChild(input);
    wall.clearSearch = find.appendChild(actionButton(doc, 'cc-wx', GLYPH.cross, 'clear-search'));
    column.appendChild(find);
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

  function buildWallQueue(doc, wall) {
    var strip = el(doc, 'div', 'cc-wqueue');

    strip.id = 'cc-wqueue';
    wall.queue = strip;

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

    return [win.__ccUi.recipeVersion, wallView.owned, wallView.recent, view.keep.on, view.keep.byKey, view.marks, view.takesUnits, wall.filter, wall.group, wall.query, wall.bagPick, wall.limit];
  }

  function wallDetailInputs(win, wall) {
    var key = wall.pick;
    var colorKey = key ? colorKeyFor(win, key) : '';
    var owned = ownedOf(colorKey);

    return [key, wall.amount, colorKey, win.__ccUi.recipeVersion, (view.wall || {}).pick, owned, keptFor(colorKey), dyesOf(key), view.marks[key], view.running, view.keep.on, yieldOf(colorKey), view.takesUnits];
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
      setText(section.count, String(matches));
    });
    dropVanishedTiles(wall.tiles, seen);
    drawRecent(win, wall, entries);
    drawWallHead(win, wall, metas, counts, shownCount, entries.length);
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

    if (filter === 'kept') return keptFor(entry.recipe.recipeKey) > 0;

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
    var tile = { node: node, key: key, img: null, mark: null, count: null, icon: '', name: '', kind: '', isFav: false, isKept: false, isPicked: false };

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

  function updateTile(wall, tile, entry) {
    var r = entry.recipe;
    var kept = keptFor(r.recipeKey);
    var owned = ownedOf(r.recipeKey);

    if (r.icon && tile.icon !== r.icon) {
      tile.icon = r.icon;
      tile.img.src = r.icon;
    }

    if (tile.name !== r.name) {
      tile.name = r.name;
      tip(tile.node, r.name);
    }

    tile.kind = entry.kind;
    tile.isFav = !!r.isFav;
    tile.isKept = kept > 0;
    tile.isPicked = r.recipeKey === wall.pick;
    setClass(tile.node, tileClass(tile));
    setText(tile.mark, STATE_MARK[entry.kind] || '');
    drawTileCount(tile.count, owned, kept);
  }

  function tileClass(tile) {
    return 'cc-ic k-' + tile.kind + (tile.isFav ? ' fav' : '') + (tile.isKept ? ' kept' : '') + (tile.isPicked ? ' sel' : '');
  }

  // Shown only when the home holds some or the recipe is kept in stock, never a bare 0. A kept recipe reads owned/kept,
  // yellow while it is under the amount kept.
  function drawTileCount(count, owned, kept) {
    var text = kept > 0 ? owned + '/' + kept : owned > 0 ? String(owned) : '';
    var isLow = kept > 0 && owned < kept;
    var isLong = text.length > 5;

    setText(count, text);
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

  function drawWallHead(win, wall, metas, counts, shownCount, total) {
    var isEmpty = shownCount === 0;

    setText(wall.titleWord, say('recipes'));
    setText(wall.count, say('countOf', shownCount, total));
    if (wall.search.placeholder !== say('search')) wall.search.placeholder = say('search');
    setTip(wall.clearSearch, say('clearSearch'));
    setTip(wall.bagClear, say('usesItemTip'));
    setText(wall.bagWord, wall.bagPick ? say('usesItem', wall.bagName) : '');
    setDisplay(wall.bagLine, !!wall.bagPick);
    drawCategoryRow(win, wall, metas);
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

  // All, then one button per category in the game's order, each with its icon and name as the tip.
  function drawCategoryRow(win, wall, metas) {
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
        cat.appendChild(el(doc, 'span', null, groupName(win, meta)));
      }

      setTip(cat, groupName(win, meta));
      setClass(cat, 'cc-wcat' + (wall.group === meta.id ? ' on' : ''));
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

  // The right side shows the picked recipe or the game's bench. The bench stays laid out behind the details, so the
  // game keeps its size right.
  function drawSideTabs(win, wall) {
    var isBench = wall.side === 'bench';
    var words = { details: say('detailsTab'), bench: say('workbench') };

    Array.prototype.forEach.call(wall.sideTabs.children, function (tab) {
      var view = tab.getAttribute('data-side');

      setText(tab, words[view]);
      setClass(tab, 'cc-wtab' + ((view === 'bench') === isBench ? ' on' : ''));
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
    var entry = wall.pick ? pickedEntry(win, wall.pick) : null;

    box.innerHTML = '';

    if (!entry) {
      box.appendChild(el(doc, 'div', 'cc-whint', say('pickHint')));

      return;
    }

    var colorKey = colorKeyFor(win, wall.pick);
    var plan = wallPickFor(colorKey, wall.amount);
    var icons = iconsOf(win);

    box.appendChild(detailTop(win, entry, colorKey));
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

  function detailTop(win, entry, colorKey) {
    var doc = win.document;
    var r = entry.recipe;
    var top = el(doc, 'div', 'cc-wdtop');
    var plate = top.appendChild(el(doc, 'div', 'cc-wplate'));
    var text = top.appendChild(el(doc, 'div'));
    var each = yieldOf(colorKey);
    var dye = dyesOf(r.recipeKey).filter(function (d) { return d.key === colorKey; })[0];
    var fav = actionButton(doc, 'cc-wfav' + (r.isFav ? ' on' : ''), STAR, 'fav');

    if (r.icon) plate.appendChild(sizedPicture(doc, r.icon, 60));
    if (each > 1) plate.appendChild(el(doc, 'em', null, 'x' + each));
    text.appendChild(el(doc, 'div', 'cc-wdname', dye ? r.name + ' (' + dye.color + ')' : r.name));
    text.appendChild(el(doc, 'span', 'cc-wst k-' + entry.kind, stateWord(entry)));
    text.appendChild(el(doc, 'div', 'cc-wown', say('youOwn', ownedOf(colorKey))));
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
    tip(line, kept ? say('keepStopTip') : say('keepTip', DEFAULT_KEEP));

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

  // ---------------------------------------------------------------- the queue along the bottom

  function drawWallQueue(win, wall) {
    var doc = win.document;
    var strip = wall.queue;
    var head = el(doc, 'div', 'cc-wqhead');
    var state = view.paused ? 'paused' : view.running ? 'running' : 'idle';
    var note = !view.running && view.headsUp ? view.headsUp : view.status;
    var list = el(doc, 'div', 'cc-wqlist');
    var icons = iconsOf(win);

    strip.innerHTML = '';
    head.appendChild(el(doc, 'span', null, say('queueTab')));
    head.appendChild(el(doc, 'span', 'cc-wpill ' + state, say({ idle: 'idle', running: 'crafting', paused: 'paused' }[state])));
    head.appendChild(tip(el(doc, 'span', 'cc-wqnote' + (note === view.headsUp && note ? ' bad' : ''), note), note));
    head.appendChild(wallStamina(doc));
    head.appendChild(wallQueueActions(doc));
    strip.appendChild(head);
    list.id = 'cc-wqlist';

    if (!view.queue.length) list.appendChild(el(doc, 'div', 'cc-wqempty', say('wallQueueEmpty')));

    view.queue.forEach(function (order, index) { list.appendChild(wallQueueRow(doc, icons, order, index)); });
    strip.appendChild(list);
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
  function wallQueueRow(doc, icons, order, index) {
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
    main.appendChild(el(doc, 'div', 'cc-wqsub', craftsLine(order)));
    if (look) main.appendChild(tip(el(doc, 'div', 'cc-wqst ' + look, stateText), stateText));
    row.appendChild(main);
    row.appendChild(orderAmount(doc, order));
    remove.setAttribute('data-id', String(order.id));
    row.appendChild(tip(remove, say('removeTip')));

    return row;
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

    if (!wall || !isSearchBox(e.target)) return;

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

    if (view.wall) {
      renderWall(win);

      return;
    }

    if (win.__ccWall) leaveWall(win);

    try {
      if (!ensureLayout(win)) return;

      followCraftOverlay(win);
      drawListIfChanged(win);
      markSelected(win);
      drawQueue(win);
      drawChain(win);
      refit(win);
      ui.renderFailures = 0;
    } catch (e) {
      ui.renderFailures += 1;
      ui.isTabOff = true;
      removeHub(win);
      throw e;
    }
  }

  function renderOne(win) {
    try {
      renderWindow(win);
    } catch (e) {
      pageDiag(win, 'render', 'could not draw on the workbench page: ' + e);
    }
  }

  // A hub that could not draw is taken off whole, so the game's list shows again; the poll tries once more later,
  // with the bench left in the game's panel from then on. The search box is let go of first, so the game is told its
  // keys are its own again.
  function removeHub(win) {
    var doc = win.document;
    var panel = doc.querySelector('.combined-panel');
    var input = doc.getElementById('cc-search');

    if (input && doc.activeElement === input) input.blur();

    returnPlanButton(doc);
    HUB_ROOTS.forEach(function (id) { removeById(doc, id); });
    untab(doc, panel);

    if (panel) panel.classList.remove('cc-hub');
    if (panel && panel.parentElement) panel.parentElement.classList.remove('cc-wide');

    refit(win);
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
    refresh();
  }

  // Redraws now, unless the mouse is down on the hub: a redraw then would replace the button being pressed. The
  // skipped redraw happens once the press is over.
  function refresh() {
    if (isHolding()) {
      hasSkippedRender = true;

      return;
    }

    hasSkippedRender = false;
    renderAll();
  }

  function renderSkipped() {
    if (!hasSkippedRender || isHolding()) return;

    hasSkippedRender = false;
    renderAll();
  }

  // Asked of the live pages each time rather than kept in a flag, so a page that goes away mid-press cannot leave
  // redraws switched off.
  function isHolding() {
    return benchWindows().some(function (win) {
      return HUB_ROOTS.some(function (id) {
        var root = win.document.getElementById(id);

        return !!(root && root.__ccPressed);
      });
    });
  }

  // A hub root's mousedown, in the capture phase so it runs before anything inside reacts. The release clears it
  // after a turn, once the click that follows it has run; a release the page never sees clears it after
  // PRESS_LIMIT_MS.
  function holdUntilReleased() {
    var root = this;
    var doc = root.ownerDocument;
    var press = {};

    // Only this press's own release counts, so an earlier press's timer cannot end a later one.
    function release() {
      if (root.__ccPressed !== press) return;

      root.__ccPressed = null;
      renderSkipped();
    }

    root.__ccPressed = press;
    doc.addEventListener('mouseup', function () { setTimeout(release, 0); }, { capture: true, once: true });
    setTimeout(release, PRESS_LIMIT_MS);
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

  // Installs on a newly opened bench, puts the hub back if the page lost it, shows the bench when a craft comes up on
  // it, keeps the running order's bar in step with the game's, and refits when the game shows or hides its recipe list.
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

    var doc = win.document;

    // The wall draws when something it shows changes. The poll only puts it back if the game rebuilt the page, and
    // keeps the craft bar going as it does for the old screen.
    if (view.wall || win.__ccWall) {
      if (!doc.getElementById(WALL_ROOT)) renderOne(win);

      followCraftOverlay(win);
      resumeCraftBar(win);

      return;
    }

    if (!doc.getElementById('cc-mid') || !doc.getElementById('cc-panel')) renderOne(win);

    followCraftOverlay(win);
    resumeCraftBar(win);
    mirrorProgress(win);
    refit(win);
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

  window.__craftinghub = { setData: setData, act: act };
  post('ready');
})();
