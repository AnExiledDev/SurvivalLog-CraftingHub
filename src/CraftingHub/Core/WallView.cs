using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;

namespace CraftingHub.Core;

/// <summary>The recipe the player picked on the icon wall, and how many crafts of it they asked for.</summary>
public readonly record struct WallPick(string Key, int Crafts);

/// <summary>
/// What the icon wall shows that only the plugin knows: how many of each recipe's item the home holds, and for the
/// picked recipe what one order of it needs, what is missing and how to get it, the parts made first and the most
/// that can be made. The page draws it as sent and works none of it out itself.
/// </summary>
public static class WallView
{
    /// <summary>The most crafts the details offer, as the page's amount box allows.</summary>
    public const int MaxCrafts = 999;

    public static string Json(RecipeBook book, IReadOnlyDictionary<int, int> stock, IReadOnlyDictionary<int, int>? home, WallPick? pick, int maxDepth,
        Func<int, string> itemName, bool isChinese, string recentKeys = "")
    {
        var json = new StringBuilder(1024);
        var recent = Recent(book, recentKeys);

        json.Append("{\"owned\":{");
        HubView.Counts(json, OwnedByKey(book, home), minimum: 1);
        json.Append('}');

        if (recent.Count > 0)
        {
            var isFirst = true;

            json.Append(",\"recent\":[");

            foreach (var key in recent)
            {
                HubView.Comma(json, ref isFirst);
                HubView.Str(json, key);
            }

            json.Append(']');
        }

        if (pick is { } picked && book.Find(picked.Key) is { } recipe)
        {
            json.Append(",\"pick\":");
            Pick(json, book, stock, recipe, Math.Clamp(picked.Crafts, 1, MaxCrafts), maxDepth, itemName, isChinese);
        }

        return json.Append('}').ToString();
    }

    /// <summary>
    /// The recipes made last, newest first, from the list the game saves (keys joined with "|"). A dyed craft counts as
    /// its plain recipe, which is the one with an icon, and recipes this bench doesn't list are left out.
    /// </summary>
    public static IReadOnlyList<string> Recent(RecipeBook book, string recentKeys)
    {
        var recent = new List<string>();

        foreach (var made in recentKeys.Split('|', StringSplitOptions.RemoveEmptyEntries))
        {
            if (book.Find(made) is not { } recipe) continue;

            var key = recipe.BaseKey ?? recipe.Key;

            if (!recent.Contains(key)) recent.Add(key);
        }

        return recent;
    }

    /// <summary>How many of each recipe's item the home holds, by recipe key.</summary>
    public static IReadOnlyDictionary<string, int> OwnedByKey(RecipeBook book, IReadOnlyDictionary<int, int>? home)
    {
        var owned = new Dictionary<string, int>();

        if (home == null) return owned;

        foreach (var recipe in book.All)
        {
            if (home.TryGetValue(recipe.ProductId, out var count) && count > 0) owned[recipe.Key] = count;
        }

        return owned;
    }

    /// <summary>
    /// The largest number of crafts the stock covers, making parts first as the queue would, up to
    /// <see cref="MaxCrafts"/>. A locked recipe makes none.
    /// </summary>
    public static int MostCrafts(RecipeBook book, IReadOnlyDictionary<int, int> stock, Recipe recipe, int maxDepth)
    {
        if (recipe.IsLocked || !IsReady(book, stock, recipe, 1, maxDepth)) return 0;

        var covered = 1;
        var tooMany = MaxCrafts + 1;

        // Covering n crafts means covering fewer too, so halving the gap finds the edge in about ten plans.
        while (tooMany - covered > 1)
        {
            var middle = covered + (tooMany - covered) / 2;

            if (IsReady(book, stock, recipe, middle, maxDepth)) covered = middle;
            else tooMany = middle;
        }

        return covered;
    }

    /// <summary>Where to get an item the plan is missing: the game's line on what unlocks it, or whether the bench makes it.</summary>
    public static string HowToGet(RecipeBook book, int itemId, bool isChinese)
    {
        var lockText = book.LockOf(itemId).TrimEnd('.', '\u3002');

        if (lockText.Length > 0) return lockText;

        return book.ProducerOf(itemId) != null ? Texts.WallMakeFirst.Pick(isChinese) : Texts.WallNotMadeHere.Pick(isChinese);
    }

    private static bool IsReady(RecipeBook book, IReadOnlyDictionary<int, int> stock, Recipe recipe, int crafts, int maxDepth) =>
        CraftPlanner.Plan(book, stock, recipe, crafts, maxDepth) is CraftPlan.Ready;

    private static void Pick(StringBuilder json, RecipeBook book, IReadOnlyDictionary<int, int> stock, Recipe recipe, int crafts, int maxDepth,
        Func<int, string> itemName, bool isChinese)
    {
        var walk = recipe.IsLocked ? null : CraftPlanner.Walk(book, stock, recipe, crafts, maxDepth);
        var isFirst = true;

        json.Append("{\"key\":");
        HubView.Str(json, recipe.Key).Append(",\"crafts\":");
        HubView.Num(json, crafts).Append(",\"max\":");
        HubView.Num(json, MostCrafts(book, stock, recipe, maxDepth)).Append(",\"needs\":[");

        foreach (var pair in recipe.Materials.OrderBy(pair => pair.Key))
        {
            HubView.Comma(json, ref isFirst);
            HubView.Num(json.Append("{\"item\":"), pair.Key).Append(",\"name\":");
            HubView.Str(json, itemName(pair.Key)).Append(",\"need\":");
            HubView.Num(json, (long)pair.Value * crafts).Append(",\"have\":");
            HubView.Num(json, stock.TryGetValue(pair.Key, out var have) ? have : 0).Append('}');
        }

        json.Append("],\"missing\":[");
        isFirst = true;

        foreach (var pair in (walk?.Missing ?? new Dictionary<int, int>()).OrderBy(pair => pair.Key))
        {
            HubView.Comma(json, ref isFirst);
            HubView.Num(json.Append("{\"item\":"), pair.Key).Append(",\"name\":");
            HubView.Str(json, itemName(pair.Key)).Append(",\"short\":");
            HubView.Num(json, pair.Value).Append(",\"how\":");
            HubView.Str(json, HowToGet(book, pair.Key, isChinese)).Append('}');
        }

        json.Append("],\"first\":[");
        isFirst = true;

        foreach (var step in walk?.Steps ?? Array.Empty<CraftStep>())
        {
            if (step.Recipe.Key == recipe.Key) continue;

            HubView.Comma(json, ref isFirst);
            json.Append("{\"key\":");
            HubView.Str(json, step.Recipe.Key).Append(",\"name\":");
            HubView.Str(json, step.Recipe.Name).Append(",\"crafts\":");
            HubView.Num(json, step.Crafts).Append('}');
        }

        json.Append("]}");
    }
}
