using System.Text.Json;
using CraftingHub.Core;
using Xunit;

namespace CraftingHub.Tests;

public class WallViewTests
{
    private const int MaxDepth = 4;

    [Fact]
    public void Tiles_count_only_items_the_home_holds()
    {
        var owned = WallView.OwnedByKey(Bench.Book(), Bench.Mats((Bench.Plank, 3), (Bench.Rope, 0), (Bench.Log, 7)));

        Assert.Equal(new Dictionary<string, int> { ["plank"] = 3 }, owned);
    }

    [Fact]
    public void Without_a_pick_the_wall_gets_only_the_counts()
    {
        using var json = Parse(WallView.Json(Bench.Book(), Bench.Mats(), Bench.Mats((Bench.Crate, 2)), null, MaxDepth, Bench.Name, isChinese: false));

        Assert.Equal(2, json.RootElement.GetProperty("owned").GetProperty("crate").GetInt32());
        Assert.False(json.RootElement.TryGetProperty("pick", out _));
    }

    [Fact]
    public void Recent_recipes_keep_the_games_order_and_leave_out_what_the_bench_does_not_list()
    {
        using var json = Parse(WallView.Json(Bench.Book(), Bench.Mats(), null, null, MaxDepth, Bench.Name, isChinese: false, recentKeys: "rope|nope|plank"));

        Assert.Equal(new[] { "rope", "plank" }, json.RootElement.GetProperty("recent").EnumerateArray().Select(key => key.GetString()));
    }

    [Fact]
    public void A_dyed_craft_is_recent_as_its_plain_recipe_and_only_once()
    {
        var redCrate = new Recipe("crate-red", "Crate", Bench.Crate, 1, Bench.Mats((Bench.Plank, 4), (Bench.Rope, 1), (90, 1)), IsLocked: false, BaseKey: "crate", DyeId: 90);

        Assert.Equal(new[] { "crate", "plank" }, WallView.Recent(Bench.Book(redCrate), "crate-red|plank|crate"));
    }

    [Fact]
    public void Nothing_made_yet_sends_no_recent_list()
    {
        using var json = Parse(WallView.Json(Bench.Book(), Bench.Mats(), null, null, MaxDepth, Bench.Name, isChinese: false));

        Assert.False(json.RootElement.TryGetProperty("recent", out _));
    }

    [Fact]
    public void A_pick_of_a_recipe_the_bench_does_not_have_sends_no_details()
    {
        using var json = Parse(WallView.Json(Bench.Book(), Bench.Mats(), null, new WallPick("nope", 1), MaxDepth, Bench.Name, isChinese: false));

        Assert.False(json.RootElement.TryGetProperty("pick", out _));
    }

    [Fact]
    public void The_details_list_needs_for_the_amount_what_is_short_and_the_parts_made_first()
    {
        // Two crates take 8 planks (4 plank crafts from 4 logs) and 2 rope (6 fibre, of which 3 are here).
        var stock = Bench.Mats((Bench.Log, 5), (Bench.Fibre, 3));

        using var json = Parse(WallView.Json(Bench.Book(), stock, null, new WallPick("crate", 2), MaxDepth, Bench.Name, isChinese: false));
        var pick = json.RootElement.GetProperty("pick");

        Assert.Equal("crate", pick.GetProperty("key").GetString());
        Assert.Equal(2, pick.GetProperty("crafts").GetInt32());
        Assert.Equal(1, pick.GetProperty("max").GetInt32());
        Assert.Equal(new[] { "Plank 8/0", "Rope 2/0" }, pick.GetProperty("needs").EnumerateArray().Select(n => $"{n.GetProperty("name").GetString()} {n.GetProperty("need").GetInt32()}/{n.GetProperty("have").GetInt32()}"));
        var missing = Assert.Single(pick.GetProperty("missing").EnumerateArray());
        Assert.Equal(Bench.Fibre, missing.GetProperty("item").GetInt32());
        Assert.Equal(3, missing.GetProperty("short").GetInt32());
        Assert.Equal(Texts.WallNotMadeHere.Pick(false), missing.GetProperty("how").GetString());
        Assert.Equal(new[] { "plank 4", "rope 2" }, pick.GetProperty("first").EnumerateArray().Select(s => $"{s.GetProperty("key").GetString()} {s.GetProperty("crafts").GetInt32()}"));
    }

    [Fact]
    public void A_missing_part_that_is_locked_says_what_unlocks_it()
    {
        Assert.Equal("Unlocked at Crafting Level 3", WallView.HowToGet(Bench.BookWithLockedRope(), Bench.Rope, isChinese: false));
    }

    [Fact]
    public void A_missing_part_the_bench_makes_says_to_make_it_first()
    {
        Assert.Equal(Texts.WallMakeFirst.Pick(true), WallView.HowToGet(Bench.Book(), Bench.Plank, isChinese: true));
    }

    [Fact]
    public void Max_is_the_most_crafts_the_stock_covers_making_parts_first()
    {
        // Each crate takes 2 logs (as planks) and 3 fibre (as rope): 9 logs and 7 fibre cover 2 crates.
        var most = WallView.MostCrafts(Bench.Book(), Bench.Mats((Bench.Log, 9), (Bench.Fibre, 7)), Bench.CrateRecipe, MaxDepth);

        Assert.Equal(2, most);
    }

    [Fact]
    public void Max_stops_at_the_amount_box_limit()
    {
        var most = WallView.MostCrafts(Bench.Book(), Bench.Mats((Bench.Log, 50000)), Bench.PlankRecipe, MaxDepth);

        Assert.Equal(WallView.MaxCrafts, most);
    }

    [Fact]
    public void A_locked_recipe_makes_none_and_lists_nothing_missing()
    {
        var loom = new Recipe("loom", "Loom", 9, 1, Bench.Mats((Bench.Log, 1)), IsLocked: true);

        using var json = Parse(WallView.Json(Bench.Book(loom), Bench.Mats((Bench.Log, 9)), null, new WallPick("loom", 1), MaxDepth, Bench.Name, isChinese: false));
        var pick = json.RootElement.GetProperty("pick");

        Assert.Equal(0, pick.GetProperty("max").GetInt32());
        Assert.Equal(0, pick.GetProperty("missing").GetArrayLength());
        Assert.Equal(0, pick.GetProperty("first").GetArrayLength());
    }

    [Fact]
    public void An_amount_past_the_limit_is_held_to_it()
    {
        using var json = Parse(WallView.Json(Bench.Book(), Bench.Mats(), null, new WallPick("plank", 5000), MaxDepth, Bench.Name, isChinese: false));

        Assert.Equal(WallView.MaxCrafts, json.RootElement.GetProperty("pick").GetProperty("crafts").GetInt32());
    }

    [Fact]
    public void The_view_carries_no_wall_while_the_new_screen_is_off()
    {
        var off = HubView.Build(new Dictionary<string, string>(), Array.Empty<QueueEntry>(), false, "", Keep());
        var on = HubView.Build(new Dictionary<string, string>(), Array.Empty<QueueEntry>(), false, "", Keep(), wall: "{\"owned\":{}}");

        using var offJson = Parse(off);
        using var onJson = Parse(on);
        Assert.False(offJson.RootElement.TryGetProperty("wall", out _));
        Assert.Equal(JsonValueKind.Object, onJson.RootElement.GetProperty("wall").GetProperty("owned").ValueKind);
    }

    [Fact]
    public void The_page_asks_for_details_by_recipe_and_amount_and_can_drop_its_pick()
    {
        Assert.Equal(new PageCommand.Pick("crate", 2), PageCommand.Parse(PageCommand.Prefix + "pick|crate|2"));
        Assert.Equal(new PageCommand.Pick("", 1), PageCommand.Parse(PageCommand.Prefix + "pick||1"));
    }

    private static KeepView Keep() => new(false, Array.Empty<KeepTarget>(), new Dictionary<string, int>());

    private static JsonDocument Parse(string json) => JsonDocument.Parse(json);
}
