using System;
using System.Collections.Generic;
using ExiledToolkit.Game;
using GameCore.HotUpdate;
using GameCore.HotUpdate.Battle.Logic;

namespace CraftingHub.Adapters;

/// <summary>
/// What unlocks making an item, in the game's words. The workbench only lists a recipe once the player knows it, so a
/// part above the player's crafting level is not on the list at all. This looks in the full production table.
/// </summary>
internal sealed class PartLocks
{
    private readonly Action<string> _log;
    private Dictionary<int, List<Config_ProductionList>>? _makersOf;
    private bool _hasLoggedFailure;

    public PartLocks(Action<string> log)
    {
        _log = log;
    }

    /// <summary>Null when the item has no recipe, when one of its recipes is unlocked, or when the game does not answer.</summary>
    public string? For(int itemId) => Read(itemId).Lock;

    /// <summary>Whether one of the item's recipes is unlocked. This works with no workbench open.</summary>
    public bool CanCraft(int itemId) => Read(itemId).CanCraft;

    private (bool CanCraft, string? Lock) Read(int itemId)
    {
        try
        {
            var tools = GameSingleton.Existing<BattleLogicWorld>()?._ToolTableManager;
            var config = GameSingleton.Existing<ConfigManager>();

            if (tools == null || config == null || (_makersOf ??= ReadMakers(config)) is not { } makersOf || !makersOf.TryGetValue(itemId, out var makers)) return (false, null);

            string? text = null;

            foreach (var maker in makers)
            {
                // A recipe this save can never have is no way to get the part.
                if (DlcEntitlement.IsProductionLocked(maker.ID) || GameKey.IsRecipeLockedForCurrentSave(maker.ID)) continue;

                var reason = tools.GetProductionCraftLockReason(maker);

                if (reason == ProductionCraftLockReason.None) return (true, null);

                text ??= Text(config, maker, reason);
            }

            return (false, text);
        }
        catch (Exception ex)
        {
            if (!_hasLoggedFailure) _log("could not read what unlocks a part, messages leave it out: " + ex.Message);

            _hasLoggedFailure = true;

            return (false, null);
        }
    }

    /// <summary>The line the game's workbench shows on a locked recipe, picked the way EvalCraftUnlocked picks it.</summary>
    private static string Text(ConfigManager config, Config_ProductionList maker, ProductionCraftLockReason reason)
    {
        if (reason == ProductionCraftLockReason.ChallengeBlocked) return GameKey.Text_Challenge_BlockedCraft;

        if (reason == ProductionCraftLockReason.NotLearned) return config.IsFurniturePlanPurchaseOnly(maker.ID) ? GameKey.Text_ToolTable_CraftLockPurchase : GameKey.Text_ToolTable_CraftLockEvent;

        var defenseLevel = config.GetDefenseRequiredLevelForRecipe(maker.ID);

        return defenseLevel > 0
            ? GameKey.Text_ToolTable_CraftLockDefenseLevel.Replace("{0}", defenseLevel.ToString())
            : GameKey.Text_ToolTable_CraftLockLevel.Replace("{0}", maker.craft_level.ToString());
    }

    /// <summary>Every plain recipe by what it makes. The table never changes in a session, so it is read once.</summary>
    private static Dictionary<int, List<Config_ProductionList>>? ReadMakers(ConfigManager config)
    {
        var map = config.GetAllProductionListMap();

        if (map == null || map.Count == 0) return null;

        var makersOf = new Dictionary<int, List<Config_ProductionList>>();

        foreach (var pair in map)
        {
            var maker = pair.Value;

            // A colored recipe is locked with its plain one.
            if (maker == null || !maker.IsUseable || maker.ProductID is not { Count: > 0 } products || config.GetDyedRecipeBase(maker.ID) != null) continue;

            if (!makersOf.TryGetValue(products[0], out var makers)) makersOf[products[0]] = makers = new List<Config_ProductionList>();

            makers.Add(maker);
        }

        return makersOf;
    }
}
