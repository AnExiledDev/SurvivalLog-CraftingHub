using System;
using System.IO;
using BepInEx;
using BepInEx.Configuration;
using BepInEx.Unity.IL2CPP;
using CraftingHub.Adapters;
using CraftingHub.Core;
using ExiledToolkit;
using ExiledToolkit.Game;
using ExiledToolkit.Kit;
using ExiledToolkit.Upgrades;
using ExiledToolkit.Web;
using HarmonyLib;

namespace CraftingHub;

[BepInPlugin(Guid, "Crafting Hub", Version)]
[BepInDependency(ToolkitGuid, ToolkitVersion)]
[BepInDependency(StackingGuid, BepInDependency.DependencyFlags.SoftDependency)]
[BepInIncompatibility(BetterCraftingGuid)]
public sealed class Plugin : BasePlugin
{
    private const string Guid = "com.dev.survivallog.craftinghub";
    private const string Version = "0.14.0";
    private const string StackingGuid = "com.dev.survivallog.stacking";

    /// <summary>The oldest Exiled's Toolkit the mod loads with: its shared helpers, toasts, live settings, UI size and upgrade screen all come from it.</summary>
    private const string ToolkitGuid = "com.dev.survivallog.exiledtoolkit";
    private const string ToolkitVersion = ">=0.53.0";

    /// <summary>Past this the log file is moved to crafting-hub.log.1 and started again.</summary>
    private const long MaxLogBytes = 1024 * 1024;

    /// <summary>The hooks that can fail every frame log this many failures of each kind.</summary>
    private const int MaxLoggedHookFailures = 3;

    /// <summary>BetterCrafting also changes the workbench's storage list, so BepInEx loads only one of the two.</summary>
    private const string BetterCraftingGuid = "com.ivmakk.survivallog.bettercrafting";

    public override void Load()
    {
        ModUiSize.Bind(Config, "CraftingHub");

        var useAllHomeStorages = Config.Bind("Storage", "UseAllHomeStorages", true,
            "Workbenches use materials from every storage in your home, not only the storages linked to them. Off: only the linked storages, like without the mod.\n" +
            "工作台可以使用家里所有储物家具中的材料，不只是接入它的那几个。关闭后只用接入的储物家具，和没装模组时一样。");
        var maxDepth = Config.Bind("Chain", "MaxDepth", 4,
            "How many layers of intermediates can be crafted for one recipe. Making planks for a crate is one layer, and 0 turns intermediates off.\n" +
            "做一个配方时，最多可以先做几层中间材料（先做出来、再拿去做成品的材料）。0 表示不做中间材料。");
        var showMarks = Config.Bind("Chain", "ShowMarks", true,
            "Mark recipes you can make once their parts are crafted: they turn amber and show under \"Parts first\". Off: they show as short, and queued orders still make the parts.\n" +
            "给先做材料就能做的配方加上标记：变成琥珀色，并显示「先做材料」。关闭后它们显示为材料不足，队列里的订单仍会先做材料。");
        var keepStocked = Config.Bind("Targets", "KeepStocked", true,
            "Adds a \"Keep in stock\" line to every recipe and a Kept filter. Each time you open a workbench, crafts are queued to bring kept items back up to their counts.\n" +
            "在每个配方的详情里加一行「保持库存」，并加上「保持中」筛选。每次打开工作台，都会把需要的制作加入队列，让这些物品补回你设定的数量。");
        var autoStart = Config.Bind("Targets", "AutoStart", true,
            new ConfigDescription("After kept items are topped up, start the queue by itself if nothing else was in it. Off: the crafts are only queued, and you press \"Craft queue\" yourself.\n" +
            "补充库存后，如果队列里原本没有别的订单，就自动开始制作。关闭后只加入队列，需要你自己点「制作队列」。", null, "ModManager.ShowWhen=KeepStocked"));
        var resumeOnReopen = Config.Bind("Queue", "ResumeOnReopen", true,
            "Closing a workbench pauses a running queue, and it carries on when you open a workbench again. Off: closing stops the queue, and you press \"Craft queue\" to carry on.\n" +
            "关掉工作台时，正在制作的队列会暂停，再次打开工作台后自动继续。关闭本选项后，关掉工作台会停止队列，要点「制作队列」才会继续。");
        var otherBenches = Config.Bind("Queue", "OtherBenches", true,
            "A paused queue carries on at whichever workbench you open next. Off: it waits for the workbench it was running on. Only matters when ResumeOnReopen is on.\n" +
            "暂停的队列会在你下一个打开的工作台继续，不一定是原来那台。关闭本选项后，只会在原来那台工作台继续。只在 ResumeOnReopen 开启时有用。");

        var iconSize = Config.Bind("Interface", "IconSize", IconSizes.Normal,
            new ConfigDescription("How big the recipe and material icons on the workbench screen are, in percent, from 75 to 200. The slider next to the workbench's search box changes this too.\n" +
            "工作台界面上配方和材料图标的大小（百分比），从 75 到 200。工作台搜索框旁边的滑块也会改这个设置。", new AcceptableValueRange<int>(IconSizes.Smallest, IconSizes.Biggest)));

        var furnitureInfo = Config.Bind("Interface", "FurnitureInfo", true,
            "Point at a furniture recipe to see its size, what you can do with it, and its power and storage. With Info Pack installed, its tooltip shows them instead when you hold Shift. Off: only the name.\n" +
            "把鼠标放在家具配方上，可以看到它的尺寸、可以进行的活动，以及用电和储物情况。装有 Info Pack 时，改为按住 Shift 在它的提示里显示。关闭后只显示名称。");

        var log = new ModLog(Log, "crafting-hub.log") { MaxFileBytes = MaxLogBytes };
        var hooks = new PatchKit(new Harmony(Guid), log.Write, MaxLoggedHookFailures);
        var keep = new KeepPorts(new HomeStock(log.Write), new KeepStore(Path.Combine(Paths.ConfigPath, Guid + ".targets.txt"), log.Write), SaveSlot.CurrentKey);

        log.Write($"===== Crafting Hub {Version} started");

        var workbench = new Workbench(log.Write);

        LiveSettings.Watch(useAllHomeStorages, isOn =>
        {
            StoragePool.Use(hooks, isOn, log.Write);

            // An open workbench counts again with the new storages.
            if (workbench.IsOpen) RecipeRefresh.Again();
        });

        Workbench.Apply(hooks, log.Write);
        RecipeRefresh.Apply(hooks, log.Write);
        CraftTicker.Log = log.Write;
        HubSettings ReadSettings() => new(Math.Max(0, maxDepth.Value), showMarks.Value, keepStocked.Value, autoStart.Value, resumeOnReopen.Value, otherBenches.Value, furnitureInfo.Value);

        var inbox = PageInbox.Listen(PageCommand.Prefix);
        var session = new HubSession(workbench, new WorkbenchPage(log.Write), inbox, keep, ReadSettings(), IsStackingLoaded, log.Write, log.WriteFileOnly)
        {
            SaveIconSize = percent => iconSize.Value = percent,
        };

        LiveSettings.Watch(() =>
        {
            var settings = ReadSettings();

            session.UseSettings(settings);
            log.Write(Describe(settings));
        }, maxDepth, showMarks, keepStocked, autoStart, resumeOnReopen, otherBenches, furnitureInfo);

        LiveSettings.Watch(iconSize, session.UseIconSize);

        CraftTicker.Session = session;
        FurnitureUpgrades.Crafter = new UpgradeCrafter(session, new PartLocks(log.Write));
        AddComponent<CraftTicker>();
        HubWarmUp.Start(log.WriteFileOnly);
    }

    private static string Describe(HubSettings settings) =>
        $"intermediates {(settings.MaxDepth > 0 ? $"up to {settings.MaxDepth} deep" : "off")}, marks {OnOff(settings.ShowMarks)}, keep stocked {OnOff(settings.KeepStocked)}, auto start {OnOff(settings.AutoStartTopUps)}, resume on reopen {OnOff(settings.ResumeOnReopen)}, other workbenches {OnOff(settings.ResumeAtOtherBenches)}, furniture info {OnOff(settings.ShowFurnitureInfo)}";

    private static string OnOff(bool isOn) => isOn ? "on" : "off";

    /// <summary>Stacking's fill takes part of a stack, so a material held in one big stack can still be used.</summary>
    private static bool IsStackingLoaded() => IL2CPPChainloader.Instance.Plugins.ContainsKey(StackingGuid);
}
