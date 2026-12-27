using System.Collections.Generic;
using System.Linq;
using ExiledToolkit.Kit;

namespace CraftingHub.Core;

/// <summary>The words the mod puts on screen: the queue's status lines, the heads-up and order notes, and the panel's own labels.</summary>
public static class Texts
{
    private const string Log = "BepInEx/crafting-hub.log";

    // Why a run paused, carried on or stopped.
    /// <summary>Who a toast is from, on its first line.</summary>
    public static readonly Phrase Source = new("Crafting Hub", "制作中心");

    public static readonly Phrase Closed = new("The workbench was closed, so the queue stopped. Press Craft queue to carry on.", "工作台已关闭，队列已停止。点「制作队列」继续。");
    public static readonly Phrase Paused = new("The workbench was closed. The queue carries on when you open it again.", "工作台已关闭。再次打开它时，队列会继续。");
    public static readonly Phrase PausedAnyBench = new("The workbench was closed. The queue carries on when you open any workbench.", "工作台已关闭。打开任意工作台时，队列会继续。");
    public static readonly Phrase Resumed = new("The workbench is open again. Carrying on with the queue.", "工作台已重新打开，继续制作队列。");
    public static readonly Phrase ResumedAnyBench = new("A workbench is open. Carrying on with the queue here.", "已打开工作台，在这里继续制作队列。");
    public static readonly Phrase Elsewhere = new("The queue carries on at the workbench it was running on. To run it here, press Stop, then Craft queue.", "队列会在原来的工作台继续。想在这里制作，先点「停止」，再点「制作队列」。");
    public static readonly Phrase StaleBatch = new("The workbench shows a batch in progress, but nothing is being made. Moving on to the next craft.", "工作台显示有一批正在制作，但实际没有在做。继续下一次制作。");
    public static readonly Phrase Busy = new("Waiting for the workbench. It has shown a craft in progress for a while with no change.", "正在等待工作台。它显示制作中已经有一段时间了，没有变化。");
    public static readonly Phrase StuckPaused = new("The workbench got stuck after the last craft. Close it and open it again to carry on with the queue.", "上一次制作后工作台卡住了。关掉再打开，队列就会继续。");
    public static readonly Phrase StuckStopped = new("The workbench got stuck after the last craft. Close it and open it again, then press Craft queue.", "上一次制作后工作台卡住了。关掉再打开，然后点「制作队列」。");
    public static readonly Phrase QueueFinished = new("Queue finished", "队列已完成");
    public static readonly Phrase TooManyIntermediates = new("Stopped after {0} intermediate crafts without finishing the recipe they were for", "已制作 {0} 次中间材料，仍没有做出要做的配方，已停止");
    public static readonly Phrase NothingToCraft = new("Nothing to craft", "没有可制作的东西");
    public static readonly Phrase LockedBecause = new("{0} is locked: {1}", "{0}已锁定：{1}");
    public static readonly Phrase Locked = new("{0} is locked", "{0}已锁定");
    public static readonly Phrase OutOfStaminaCost = new("Out of stamina: {0} needs {1} per craft, you have {2}", "精力不足：{0}每次制作需要 {1}，你现在有 {2}");
    public static readonly Phrase OutOfStamina = new("Out of stamina: not enough to craft {0} once", "精力不足：不够制作一次{0}");
    public static readonly Phrase NotLaidOut = new("The game did not lay out the materials for {0}", "游戏没有摆好{0}的材料");
    public static readonly Phrase NoCraftAllowed = new("The materials for {0} are laid out, but the game won't craft it", "{0}的材料已摆好，但游戏不让制作");
    public static readonly Phrase TooMuchOnBench = new("The workbench has more than one craft's worth of materials for {0}. The game only crafts from exactly one craft's worth, so take the extra off the workbench.", "工作台上{0}的材料超过一次制作的量。游戏只用正好一次的量制作，请把多余的从工作台上拿走。");
    public static readonly Phrase DidNotStart = new("The craft of {0} did not start", "{0}的制作没有开始");
    public static readonly Phrase ResultStuck = new("The result screen did not close", "结果界面没有关闭");
    public static readonly Phrase NothingMadeTwice = new("The game made nothing from {0} twice in a row. Press Craft queue to try again.", "游戏连续两次没有做出{0}。点「制作队列」重试。");
    public static readonly Phrase NothingMadeOnce = new("The game made nothing from the last {0} craft. Trying again.", "刚才的{0}制作没有做出东西，正在重试。");

    // What the next step of the queue is waiting on.
    public static readonly Phrase NotListed = new("{0} is not in your recipe list yet", "{0}还不在你的配方列表里");
    public static readonly Phrase NotUnlocked = new("{0} is not unlocked yet", "{0}还没有解锁");
    public static readonly Phrase CannotMake = new("Can't make {0} ×{1}: short of {2}", "无法制作{0} ×{1}：缺少{2}");

    /// <summary>A missing part and the game's line on what unlocks making it.</summary>
    public static readonly Phrase LockedPart = new("{0} ({1})", "{0}（{1}）");
    public static readonly Phrase NoPlan = new("Can't work out how to make {0}", "无法安排{0}的制作");
    public static readonly Phrase CouldNotReadBench = new("Could not read the workbench", "无法读取工作台");

    // The queue's forecast: a note per order, and one heads-up line.
    public static readonly Phrase HeadsUpShort = new("Heads up: {0} is short of {1}. The queue will stop there.", "注意：{0}缺少{1}。队列会在这里停下。");
    public static readonly Phrase HeadsUpLocked = new("Heads up: {0} is not unlocked yet. The queue will stop there.", "注意：{0}还没有解锁。队列会在这里停下。");
    public static readonly Phrase HeadsUpNotListed = new("Heads up: {0} is not in your recipe list yet. The queue will stop there.", "注意：{0}还不在你的配方列表里。队列会在这里停下。");
    public static readonly Phrase NoteNotListed = new("Not in your recipe list yet", "还不在你的配方列表里");
    public static readonly Phrase NoteLocked = new("Not unlocked yet", "还没有解锁");
    public static readonly Phrase NoteShort = new("Short: {0}", "缺少：{0}");
    public static readonly Phrase MakesFirst = new("Makes first: {0}", "先制作：{0}");
    public static readonly Phrase Ready = new("Ready", "就绪");

    // How to get a part the new screen says is missing.
    public static readonly Phrase WallMakeFirst = new("Make it at the workbench first", "先在工作台做出来");
    public static readonly Phrase WallNotMadeHere = new("The workbench can't make this. Find or gather it.", "工作台做不了这个。去找或去采集。");

    // Keeping items in stock.
    public static readonly Phrase WaitsCannotMake = new("the queue holds {0}, which this workbench cannot make", "队列里有{0}，这个工作台做不了");
    public static readonly Phrase WaitsLocked = new("the queue holds {0}, which is not unlocked yet", "队列里有{0}，它还没有解锁");
    public static readonly Phrase KeepWaits = new("Keep stocked is waiting: {0}", "保持库存暂缓：{0}");
    public static readonly Phrase KeepQueued = new("Keep stocked: queued {0}", "保持库存：已加入队列 {0}");
    public static readonly Phrase KeepShort = new("Keep stocked: not enough materials for {0}", "保持库存：材料不够制作{0}");
    public static readonly Phrase KeepQueuedAndShort = new("Keep stocked: queued {0}. Not enough materials for {1}.", "保持库存：已加入队列 {0}。材料不够制作{1}。");
    public static readonly Phrase Keeping = new("Keeping {0} {1} in stock", "保持{1}库存 {0} 个");
    public static readonly Phrase NoLongerKeeping = new("No longer keeping {0} in stock", "不再保持{0}的库存");
    public static readonly Phrase NoSaveLoaded = new("No save is loaded, so this can't be kept in stock", "没有载入存档，所以无法保持这个物品的库存");
    public static readonly Phrase TargetsUnreadable = new("The keep stocked file could not be read, so nothing was changed (see the log)", "无法读取保持库存文件，所以没有做任何修改（详见日志）");
    public static readonly Phrase NotSaved = new("{0} (could not save it to the keep stocked file, see the log)", "{0}（无法保存到保持库存文件，详见日志）");
    public static readonly Phrase TargetsFileUnreadable = new("The keep stocked file could not be read (see the log)", "无法读取保持库存文件（详见日志）");
    public static readonly Phrase NotListedRecipe = new("That recipe is not in your recipe list yet", "这个配方还不在你的配方列表里");

    // The queue's buttons and the session around them.
    public static readonly Phrase RepeatedErrors = new($"The craft queue stopped after repeated errors. Details are in {Log}", $"制作队列多次出错后已停止。详情见 {Log}");
    public static readonly Phrase Queued = new("Queued {0} ×{1}", "已加入队列：{0} ×{1}");
    public static readonly Phrase QueueEmpty = new("The queue is empty", "队列是空的");
    public static readonly Phrase Running = new("Running the queue", "正在运行队列");
    public static readonly Phrase RefusedHere = new("The queue is paused and carries on here in a moment. To craft this now, press Stop first.", "队列已暂停，稍后会在这里继续。想现在制作这个，请先点「停止」。");
    public static readonly Phrase RefusedElsewhere = new("The queue is paused and carries on at the workbench it was running on. To craft this now, press Stop first.", "队列已暂停，会在原来的工作台继续。想现在制作这个，请先点「停止」。");
    public static readonly Phrase MakingNext = new("Making {0} x{1} next, once the craft in progress is done", "当前制作完成后，接着制作{0} x{1}");
    public static readonly Phrase MakingNow = new("Making {0} ×{1} with its intermediates", "正在制作{0} ×{1}，包括它的中间材料");
    public static readonly Phrase OrderRemoved = new("Stopped because the order being crafted was removed", "正在制作的订单被移除了，已停止");
    public static readonly Phrase Crafting = new("Crafting {0} ×{1}{2}", "正在制作{0} ×{1}{2}");
    public static readonly Phrase ForOrder = new(" for {0}", "（为{0}）");
    public static readonly Phrase Stopped = new("Stopped", "已停止");
    public static readonly Phrase QueueCleared = new("Queue cleared", "队列已清空");
    public static readonly Phrase AnotherSave = new("Another save was loaded", "载入了另一个存档");

    /// <summary>The panel's labels, by the key page.js asks for them with.</summary>
    public static readonly IReadOnlyList<(string Key, Phrase Phrase)> Page = new (string, Phrase)[]
    {
        ("filterAll", new("All", "全部")),
        ("filterUnlocked", new("Unlocked", "已解锁")),
        ("filterNow", new("Can make", "能做")),
        ("filterVia", new("Parts first", "先做材料")),
        ("filterShort", new("Short", "材料不足")),
        ("filterKept", new("Kept", "保持中")),
        ("recent", new("Recent", "最近制作")),
        ("oneLess", new("One less", "少一个")),
        ("oneMore", new("One more", "多一个")),
        ("locked", new("Locked", "已锁定")),
        ("canMakeNow", new("Can make now", "现在能做")),
        ("shortOf", new("Short: {0}", "缺少：{0}")),
        ("cannotMake", new("Cannot make now", "现在做不了")),
        ("clearSearch", new("Clear the search", "清空搜索")),
        ("search", new("Search recipes or materials", "搜索配方或材料")),
        ("recipes", new("Recipes", "配方")),
        ("outOfStamina", new("Stamina too low to craft. Rest, then press \"Craft queue\" to carry on.", "精力不足，无法制作。休息后按「制作队列」继续。")),
        ("keepInStock", new("Keep in stock", "保持库存")),
        ("keepInStockAside", new("topped up when you open a workbench", "打开工作台时补充")),
        ("craftQueue", new("Craft queue", "制作队列")),
        ("materials", new("Materials", "材料")),
        ("materialsAside", new("need / you have", "需要 / 拥有")),
        ("countOf", new("{0} of {1}", "{0} / {1}")),
        ("noMatch", new("No recipes match \"{0}\".", "没有符合「{0}」的配方。")),
        ("noRecipes", new("No recipes match this filter.", "没有符合这个筛选的配方。")),
        ("allGroups", new("All groups", "全部分组")),
        ("canMakeCount", new("{0} / {1} can make", "{0} / {1} 可制作")),
        ("staminaCost", new("{0} stamina", "精力 {0}")),
        ("add", new("Add", "添加")),
        ("addTip", new("Add this many crafts to the queue", "把这么多次制作加入队列")),
        ("keepTip", new("Keep {0} of this in your home. Opening any workbench queues the crafts to top it back up.", "在家里保持 {0} 个。打开任意工作台时，会把补回数量所需的制作加入队列。")),
        ("keepStopTip", new("Stop keeping this in stock", "不再保持这个的库存")),
        ("queueEmptyHint", new("The queue is empty. Use Add on any recipe.", "队列是空的。在任意配方上点「添加」。")),
        ("idle", new("Idle", "空闲")),
        ("crafting", new("Crafting", "制作中")),
        ("paused", new("Paused", "已暂停")),
        ("stamina", new("Stamina", "精力")),
        ("staminaHave", new("Stamina {0}", "精力 {0}")),
        ("staminaOut", new("{0} (out)", "{0}（不足）")),
        ("dragTip", new("Drag to change the order", "拖动可调整顺序")),
        ("ready", new("Ready", "就绪")),
        ("removeTip", new("Remove from the queue", "从队列移除")),
        ("orderSummary", new("{0}, {1}", "{0}，{1}")),
        ("itemSep", new(", ", "、")),
        ("workbench", new("Workbench", "工作台")),
        ("topUp", new("Top-up", "补充")),
        ("noMaterials", new("No materials to show.", "没有要显示的材料。")),
        ("nothingQueued", new("Nothing queued.", "队列里没有东西。")),
        ("shortN", new("short {0}", "缺 {0}")),
        ("shortItem", new("{0} short {1}", "{0}缺 {1}")),
        ("enough", new("ok", "足够")),
        ("craftingNow", new("Crafting...", "制作中…")),
        ("stop", new("Stop", "停止")),
        ("stopTip", new("Stop the queue. Nothing more is started, and the queue is kept.", "停止队列。不再开始新的制作，队列会保留。")),
        ("clear", new("Clear", "清空")),
        ("clearTip", new("Empty the queue", "清空队列")),
        ("queueIsEmpty", new("Queue is empty", "队列是空的")),
        ("craftQueueTip", new("Craft everything in the queue, making intermediates as needed", "制作队列里的所有物品，需要时先做中间材料")),
        ("nothingKept", new("Nothing kept in stock. Use the bell on any recipe.", "还没有保持库存的物品。在任意配方上点铃铛。")),
        ("unkeepTip", new("Stop keeping {0} in stock", "不再保持{0}的库存")),
        ("craftChain", new("Craft with intermediates", "连同中间材料一起制作")),
        ("craftChainTip", new("Make the missing intermediates first, then this, using the amount set on its recipe card", "先做缺少的中间材料，再按配方卡上设定的数量制作这个")),
        ("queueTab", new("Queue", "队列")),
        ("queueNeeds", new("queue needs {0}", "队列需要 {0}")),
        ("queueNeedsTip", new("Stamina the queued orders take, not counting the intermediates made on the way", "队列中订单所需的精力，不含途中制作的中间材料")),
        ("shortCount", new("{0} short", "{0} 种不足")),
        ("allCovered", new("Nothing missing", "不缺材料")),
        ("showAll", new("show all {0}", "显示全部 {0}")),
        ("materialsTip", new("Show or hide every material the queue uses", "显示或隐藏队列用到的所有材料")),
        ("amountTip", new("How many crafts Add puts in the queue", "点「添加」时加入队列的制作次数")),
        ("plainTip", new("Plain, no dye", "原色，不染色")),
        ("dyeTip", new("{0}: takes {1} dye per craft, you have {2}", "{0}：每次制作用 {1} 份染料，你有 {2} 份")),
        ("filterFavorites", new("Favorites", "收藏")),
        ("pickHint", new("Pick a recipe to see what it needs.", "选一个配方，看看它需要什么。")),
        ("youOwn", new("You own {0}", "你有 {0} 个")),
        ("favoriteTip", new("Mark as a favorite", "加入收藏")),
        ("unfavoriteTip", new("Take off your favorites", "取消收藏")),
        ("keepOff", new("Off", "关")),
        ("needsHead", new("Needs", "需要")),
        ("detailsTab", new("Details", "详情")),
        ("stillNeed", new("Still need", "还缺")),
        ("madeFirst", new("Made first", "先做")),
        ("max", new("Max", "最多")),
        ("maxTip", new("As many as you can make", "能做多少做多少")),
        ("craftNow", new("Craft", "制作")),
        ("craftNowTip", new("Make this many now, making the parts first", "现在做这么多，先做出需要的材料")),
        ("addToQueue", new("Add to queue", "加入队列")),
        ("usesItem", new("Uses {0}", "用到{0}")),
        ("usesItemTip", new("Show every recipe again", "重新显示所有配方")),
        ("wallQueueEmpty", new("The queue is empty. Pick a recipe and press Add to queue.", "队列是空的。选一个配方，点「加入队列」。")),
    };

    /// <summary>The panel's counts, sent as "name.one" and "name". {0} is the count.</summary>
    public static readonly IReadOnlyList<(string Name, Counted Counted)> PageCounts = new (string, Counted)[]
    {
        ("craft", new(new("{0} craft", "{0} 次制作"), new("{0} crafts", "{0} 次制作"))),
        ("craftMakes", new(new("{0} craft, makes {1}", "{0} 次制作，产出 {1}"), new("{0} crafts, makes {1}", "{0} 次制作，产出 {1}"))),
        ("order", new(new("{0} order", "{0} 个订单"), new("{0} orders", "{0} 个订单"))),
    };

    /// <summary>The words page.js reads by name, sent in the game's language and again when the translation changes.</summary>
    public static readonly ExiledToolkit.Web.PageWords Words = new("window.__craftinghubWords", Page, PageCounts);

    public static IReadOnlyList<Phrase> All { get; } = Collect();

    private static List<Phrase> Collect()
    {
        var all = typeof(Texts).GetFields().Where(field => field.FieldType == typeof(Phrase)).Select(field => (Phrase)field.GetValue(null)!).ToList();

        foreach (var (_, phrase) in Page) all.Add(phrase);

        foreach (var (_, counted) in PageCounts)
        {
            all.Add(counted.One);
            all.Add(counted.Many);
        }

        return all;
    }
}
