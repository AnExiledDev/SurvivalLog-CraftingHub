using CraftingHub.Core;
using Xunit;

namespace CraftingHub.Tests;

/// <summary>
/// The icon wall page.js draws: what it builds, what it writes when the view changes,
/// that it leaves nothing behind, and how it uses Storage Hub's bag column.
/// </summary>
public class IconWallTests
{
    // Each material carries the item id the game sends in _mats, which the bag column's pick is matched against.
    private const string Recipes = """
        [
          { recipeKey: 'plank', name: 'Plank', icon: 'plank.png', canCraft: true, noteCategory: 1,
            _mats: [{ id: 1, icon: 'log.png', name: 'Log', need: 1, have: 5, hasEnough: true }] },
          { recipeKey: 'rope', name: 'Rope', icon: 'rope.png', canCraft: false, noteCategory: 1,
            _mats: [{ id: 3, name: 'Fibre', need: 3, have: 1, hasEnough: false }] },
          { recipeKey: 'crate', name: 'Crate', icon: 'crate.png', canCraft: false, noteCategory: 2,
            _mats: [{ id: 2, name: 'Plank', need: 4, have: 0, hasEnough: false }, { id: 4, name: 'Rope', need: 1, have: 0, hasEnough: false }] },
          { recipeKey: 'shelf', name: 'Shelf', icon: 'shelf.png', canCraft: true, noteCategory: 2,
            _mats: [{ id: 2, name: 'Plank', need: 2, have: 9, hasEnough: true }] },
          { recipeKey: 'shirt', name: 'Shirt', icon: 'shirt.png', canCraft: false, craftLocked: true, craftLockText: 'Needs a loom', noteCategory: 3,
            _mats: [{ id: 3, name: 'Fibre', need: 6, have: 1, hasEnough: false }] }
        ]
        """;

    // The plugin's answer for one crate: 3 fibre short, which the bench cannot make, and 2 plank crafts first.
    private const string CratePick = """
        {"owned":{},"pick":{"key":"crate","crafts":1,"max":0,"needs":[],
          "missing":[{"item":3,"name":"Fibre","short":3,"how":"Find or gather it."}],
          "first":[{"key":"plank","name":"Plank","crafts":2}]}}
        """;

    private const string BenchShown = "benchDoc().querySelector('.combined-panel').classList.contains('cc-wbench')";

    private static readonly KeepView NoKeep = new(false, Array.Empty<KeepTarget>(), new Dictionary<string, int>());

    // ---------------------------------------------------------------- the work a draw does

    [Fact]
    public void Opening_with_200_recipes_builds_only_the_first_tiles_and_more_as_the_list_scrolls()
    {
        var page = WallWith("manyRecipes(200)");

        Assert.Equal(40, page.Number("wallTiles().length"));
        Assert.Equal(40, page.Number("shownTiles().length"));
        Assert.Equal(1, page.Number("watchedCount()"));

        page.Run("seeMarkers()");
        page.Frame();

        Assert.Equal(80, page.Number("wallTiles().length"));
    }

    [Fact]
    public void The_same_recipes_again_write_nothing_on_the_wall()
    {
        var page = WallWith("manyRecipes(60)");

        page.Run("resetTouched()");
        page.RecipeMsg("manyRecipes(60)");
        page.Frame();

        Assert.Equal(0, page.Number("wallWrites()"));
    }

    [Fact]
    public void One_changed_count_touches_one_tile()
    {
        var page = WallWith("manyRecipes(60)");

        page.Run("resetTouched()");
        page.Show(View(Owned("\"r1\":3")));
        page.Frame();

        Assert.Equal(1, page.Number("tilesTouched()"));
        Assert.Equal("3", page.Text("wallTile('r1').querySelector('em').textContent"));
    }

    [Fact]
    public void A_new_pick_touches_two_tiles_and_lays_the_recipe_on_the_bench()
    {
        var page = WallWith("manyRecipes(60)");

        page.Press("wallTile('r0')");
        page.Frame();
        page.Run("resetTouched()");
        page.Press("wallTile('r1')");
        page.Frame();

        Assert.Equal(2, page.Number("tilesTouched()"));
        Assert.False(page.Truth("wallTile('r0').classList.contains('sel')"));
        Assert.True(page.Truth("wallTile('r1').classList.contains('sel')"));
        Assert.Equal("r1", page.Text("sentActions('RECIPE_CLICK').slice(-1)[0].data.recipeKey"));
        Assert.Equal(new PageCommand.Pick("r1", 1), page.Posted.OfType<PageCommand.Pick>().Last());
    }

    [Fact]
    public void Search_only_shows_and_hides_tiles()
    {
        var page = WallWith("manyRecipes(30)");

        page.Run("resetTouched()");
        page.Run("searchWall('recipe 1')");
        page.Frame();

        Assert.Equal(0, page.Number("nodesMade"));
        Assert.Equal(0, page.Number("tilesTouched()"));
        Assert.Equal(11, page.Number("shownTiles().length"));
        Assert.Equal("none", page.Text("wallTile('r2').style.display"));
    }

    [Fact]
    public void Twenty_changes_in_one_frame_draw_once()
    {
        var page = WallWith("manyRecipes(30)");
        var draws = page.Number("wallDraws()");

        for (var i = 1; i <= 20; i++) page.Show(View(Owned($"\"r0\":{i}")));

        Assert.Equal(1, page.Number("pendingFrames.length"));

        page.Frame();

        Assert.Equal(draws + 1, page.Number("wallDraws()"));
        Assert.Equal("20", page.Text("wallTile('r0').querySelector('em').textContent"));
    }

    [Fact]
    public void An_idle_wall_has_no_timers_or_frames_and_the_poll_does_not_draw_it()
    {
        var page = new PageScript();

        page.OpenBench();
        page.Advance(10_000);

        var timers = page.Number("timers.length");

        page.Show(View(Owned("")));
        page.RecipeMsg("manyRecipes(30)");
        page.Frame();
        page.Advance(10_000);

        Assert.Equal(timers, page.Number("timers.length"));
        Assert.Equal(0, page.Number("pendingFrames.length"));
        Assert.Equal(1, page.Number("intervals.length"));

        var draws = page.Number("wallDraws()");

        page.Run("resetTouched()");
        page.Poll();
        page.Poll();
        page.Frame();

        Assert.Equal(draws, page.Number("wallDraws()"));
        Assert.Equal(0, page.Number("wallWrites()"));
    }

    // ---------------------------------------------------------------- opened and closed

    [Fact]
    public void Closing_the_bench_leaves_no_listeners_observers_frames_or_bag_column()
    {
        var page = new PageScript();

        page.OpenBench();
        page.RecipeMsg(Recipes);

        var onDocument = page.Number("benchDoc().listeners.length");
        var onWindow = page.Number("bench().listeners.length");

        page.Run("var column = fakeBagColumn()");
        page.Show(View(Owned("")));
        page.Frame();
        page.Show(View(Owned("\"plank\":1")));
        page.Run("closeBench()");

        Assert.Equal(1, page.Number("column.unmounts"));
        Assert.Equal(0, page.Number("window.listeners.length"));
        Assert.Equal(0, page.Number("watchedCount()"));
        Assert.Equal(0, page.Number("sizeObservers.length"));
        Assert.Equal(0, page.Number("pendingFrames.length"));
        Assert.Equal(onDocument, page.Number("benchDoc().listeners.length"));
        Assert.Equal(onWindow, page.Number("bench().listeners.length"));
        Assert.False(page.Truth("!!$('cc-wroot')"));
    }

    [Fact]
    public void The_normal_list_is_hidden_but_still_fed_so_it_can_come_back()
    {
        var page = WallWith(Recipes);
        var renders = page.Number("bench().renders");

        page.RecipeMsg(Recipes);

        Assert.Equal(renders + 1, page.Number("bench().renders"));
        Assert.Equal("display:none!important", page.Text("cssRule('.combined-panel.cc-walled .notes-section')"));
        Assert.True(page.Truth("!!benchDoc().querySelector('.notes-section')"));
    }

    [Fact]
    public void The_furniture_plan_button_sits_with_the_filters_and_still_opens_the_plan()
    {
        var page = WallWith(Recipes);

        Assert.True(page.Truth("benchDoc().querySelector('.cc-wfilters').contains(benchDoc().querySelector('.fpx-entry'))"));

        page.Press("benchDoc().querySelector('.fpx-entry')");

        Assert.Equal(1, page.Number("bench().planOpens"));
    }

    // ---------------------------------------------------------------- tiles

    [Fact]
    public void A_tile_count_shows_only_what_is_owned_or_kept()
    {
        var keep = new KeepView(true, new[] { new KeepTarget(Bench.Rope, "rope", "Rope", 5) }, new Dictionary<string, int> { ["rope"] = 5 });
        var page = WallWith(Recipes, View(Owned("\"rope\":3,\"shelf\":1234"), keep));

        Assert.Equal("3/5", page.Text("wallTile('rope').querySelector('em').textContent"));
        Assert.Equal("low", page.Text("wallTile('rope').querySelector('em').className"));
        Assert.Equal("1234", page.Text("wallTile('shelf').querySelector('em').textContent"));
        Assert.Equal("", page.Text("wallTile('plank').querySelector('em').textContent"));
        Assert.Equal("", page.Text("wallControl('filter', 'data-filter', 'kept').style.display"));
    }

    [Fact]
    public void The_kept_filter_is_hidden_while_keep_in_stock_is_off()
    {
        var page = WallWith(Recipes);

        Assert.Equal("none", page.Text("wallControl('filter', 'data-filter', 'kept').style.display"));
    }

    [Fact]
    public void Tiles_are_coloured_by_what_can_be_made()
    {
        var page = WallWith(Recipes, View(Owned(""), marks: new Dictionary<string, string> { ["crate"] = "Makes first: Plank x2" }));

        Assert.True(page.Truth("wallTile('plank').classList.contains('k-now')"));
        Assert.True(page.Truth("wallTile('crate').classList.contains('k-via')"));
        Assert.True(page.Truth("wallTile('rope').classList.contains('k-short')"));
        Assert.True(page.Truth("wallTile('shirt').classList.contains('k-locked')"));
    }

    [Fact]
    public void The_can_make_filter_keeps_only_what_can_be_made_now_or_through_parts()
    {
        var page = WallWith(Recipes, View(Owned(""), marks: new Dictionary<string, string> { ["crate"] = "Makes first: Plank x2" }));

        page.Press("wallControl('filter', 'data-filter', 'can')");
        page.Frame();

        Assert.Equal("plank,crate,shelf", page.Text("shownTiles().map(function (t) { return t.getAttribute('data-key'); }).join(',')"));
    }

    // ---------------------------------------------------------------- details

    [Fact]
    public void Add_to_queue_and_craft_send_the_picked_recipe_and_amount()
    {
        var page = WallWith(Recipes);

        page.Press("wallTile('plank')");
        page.Frame();
        page.Press("wallControl('amt-more')");
        page.Frame();
        page.Press("wallControl('add')");
        page.Press("wallControl('craft')");

        Assert.Equal(new PageCommand.Pick("plank", 2), page.Posted.OfType<PageCommand.Pick>().Last());
        Assert.Contains(new PageCommand.Add("plank", 2), page.Posted);
        Assert.Contains(new PageCommand.CraftNow("plank", 2), page.Posted);
    }

    [Fact]
    public void The_details_show_what_is_still_missing_and_how_to_get_it_from_the_plugin()
    {
        var page = WallWith(Recipes);

        page.Press("wallTile('crate')");
        page.Frame();
        page.Show(View(CratePick));
        page.Frame();

        var details = page.Text("$('cc-wdet').textContent");
        Assert.Contains("Fibre", details);
        Assert.Contains("Find or gather it.", details);
        Assert.Contains("Plank", details);
        Assert.True(page.Truth("wallControl('max').disabled"));
    }

    // ---------------------------------------------------------------- the bench beside the details

    [Fact]
    public void The_bench_shows_from_its_tab_and_picking_a_recipe_goes_back_to_the_details()
    {
        var page = WallWith(Recipes);

        Assert.False(page.Truth(BenchShown));

        page.Press("wallControl('side', 'data-side', 'bench')");
        Assert.True(page.Truth(BenchShown));

        page.Press("wallTile('plank')");
        Assert.False(page.Truth(BenchShown));
    }

    [Fact]
    public void A_craft_the_player_starts_shows_the_bench_until_its_result_is_closed()
    {
        var page = WallWith(Recipes);

        page.Press("wallTile('plank')");
        page.Run("$('crafting-overlay').style.display = 'flex'");
        page.Poll();
        Assert.True(page.Truth(BenchShown));

        page.Run("$('crafting-overlay').style.display = 'none'");
        page.Poll();
        Assert.False(page.Truth(BenchShown));
    }

    [Fact]
    public void A_player_who_was_on_the_bench_stays_there_after_a_craft()
    {
        var page = WallWith(Recipes);

        page.Press("wallControl('side', 'data-side', 'bench')");
        page.Run("$('crafting-overlay').style.display = 'flex'");
        page.Poll();
        page.Run("$('crafting-overlay').style.display = 'none'");
        page.Poll();

        Assert.True(page.Truth(BenchShown));
    }

    // ---------------------------------------------------------------- the queue

    [Fact]
    public void The_queue_buttons_change_an_order_and_a_refused_change_is_put_back()
    {
        var page = WallWith(Recipes);
        var view = HubView.Build(new Dictionary<string, string>(), new[] { new QueueEntry("plank", "Plank", 2, Id: 4) }, false, "", NoKeep, wall: Owned(""));

        page.Show(view);
        page.Frame();
        page.Press("wallControl('q-amt-more')");
        page.Frame();

        Assert.Contains(new PageCommand.Amount(4, 3), page.Posted);
        Assert.Contains("3", page.Text("$('cc-wqlist').textContent"));

        page.Show(view);
        page.Frame();

        Assert.DoesNotContain("3", page.Text("$('cc-wqlist').textContent"));
    }

    // ---------------------------------------------------------------- the bag column

    [Fact]
    public void Without_the_bag_column_the_game_bag_stays_in_view()
    {
        var page = WallWith(Recipes);

        Assert.False(page.Truth("!!$('cc-bagcol')"));
        Assert.False(page.Truth("benchDoc().querySelector('.ui-container').classList.contains('cc-bagcol-on')"));
    }

    // 1230 is a bag of 1.5 times the wall's 820, which the page would shrink everything for.
    [Fact]
    public void The_wall_grows_as_tall_as_a_big_game_bag()
    {
        var page = WallWith(Recipes);

        page.Run("sizeBag(300, 700)");
        page.Frame();

        Assert.Equal(1, page.Number("wallScale()"));

        page.Run("sizeBag(300, 1230)");
        page.Frame();

        Assert.Equal(1.5, page.Number("wallScale()"));

        page.Run("sizeBag(300, 700)");
        page.Frame();

        Assert.Equal(1, page.Number("wallScale()"));
    }

    [Fact]
    public void The_wall_does_not_grow_past_the_width_of_the_window()
    {
        var page = WallWith(Recipes);

        page.Run("bench().innerWidth = 1048; bench().innerHeight = 848; sizeBag(300, 700); sizeBag(300, 1230)");
        page.Frame();

        // 1000 by 800 of room next to a bag 1230 tall is 1537 wide; less the bag and the gap, that is 1213 for 1076.
        Assert.Equal(1.12, page.Number("wallScale()"));
    }

    [Fact]
    public void The_same_bag_size_again_fits_nothing()
    {
        var page = WallWith(Recipes);

        page.Run("sizeBag(300, 700); sizeBag(300, 1230)");
        page.Frame();

        var fits = page.Number("bench().fits");

        page.Run("sizeBag(300, 1230)");

        Assert.Equal(0, page.Number("pendingFrames.length"));
        Assert.Equal(fits, page.Number("bench().fits"));
    }

    [Fact]
    public void The_wall_waits_for_the_drop_before_it_grows()
    {
        var page = WallWith(Recipes);

        page.Run("sizeBag(300, 700); gameDrag(true); sizeBag(300, 1230)");
        page.Frame();

        Assert.Equal(1, page.Number("wallScale()"));

        page.Run("gameDrag(false)");
        page.Show(View(Owned("\"plank\":1")));
        page.Frame();

        Assert.Equal(1.5, page.Number("wallScale()"));
    }

    [Fact]
    public void The_wall_is_its_normal_size_beside_the_bag_column()
    {
        var page = WallWith(Recipes);

        page.Run("sizeBag(300, 700); sizeBag(300, 1230)");
        page.Frame();
        page.Run("var column = fakeBagColumn()");
        page.Frame();

        Assert.Equal(1, page.Number("wallScale()"));
    }

    [Fact]
    public void A_bag_column_that_arrives_later_is_mounted_for_the_workbench()
    {
        var page = WallWith(Recipes);

        page.Run("var column = fakeBagColumn()");
        page.Frame();

        Assert.Equal(1, page.Number("column.mounts.length"));
        Assert.Equal("workbench", page.Text("column.mounts[0].options.kind"));
        Assert.Equal("cc-bagcol", page.Text("column.mounts[0].host.id"));
        Assert.True(page.Truth("column.mounts[0].host.isConnected"));
        Assert.True(page.Truth("benchDoc().querySelector('.ui-container').classList.contains('cc-bagcol-on')"));
        Assert.Equal("workbench-grid", page.Text("column.mounts[0].options.dropTarget().id"));
    }

    [Fact]
    public void The_bag_column_lights_what_the_picked_recipe_needs_once_per_change()
    {
        var page = WallWith(Recipes);

        page.Run("var column = fakeBagColumn()");
        page.Frame();
        page.Press("wallTile('crate')");
        page.Frame();
        page.Show(View(Owned("\"crate\":1")));
        page.Frame();

        Assert.Equal("2,4", page.Text("column.needs.join('|')"));
    }

    [Fact]
    public void An_item_picked_in_the_bag_column_shows_only_the_recipes_that_use_it()
    {
        var page = WallWith(Recipes);

        page.Run("var column = fakeBagColumn()");
        page.Frame();
        page.Run("column.mounts[0].options.onPick(2, 'Plank')");
        page.Frame();

        Assert.Equal("crate,shelf", page.Text("shownTiles().map(function (t) { return t.getAttribute('data-key'); }).join(',')"));
        Assert.Contains("Plank", page.Text("benchDoc().querySelector('.cc-wbag').textContent"));

        page.Run("column.mounts[0].options.onPick(0, '')");
        page.Frame();

        Assert.Equal(5, page.Number("shownTiles().length"));
    }

    [Fact]
    public void Turning_the_bag_column_off_unmounts_it_and_shows_the_game_bag()
    {
        var page = WallWith(Recipes);

        page.Run("var column = fakeBagColumn()");
        page.Frame();
        page.Run("dropBagColumn()");
        page.Frame();

        Assert.Equal(1, page.Number("column.unmounts"));
        Assert.False(page.Truth("!!$('cc-bagcol')"));
        Assert.False(page.Truth("benchDoc().querySelector('.ui-container').classList.contains('cc-bagcol-on')"));
    }

    [Fact]
    public void A_bag_column_that_refuses_the_workbench_is_asked_once_and_the_game_bag_stays()
    {
        var page = WallWith(Recipes);

        page.Run("var column = fakeBagColumn(true)");
        page.Frame();
        page.Show(View(Owned("\"plank\":1")));
        page.Frame();

        Assert.Equal(1, page.Number("column.mounts.length"));
        Assert.False(page.Truth("!!$('cc-bagcol')"));
        Assert.False(page.Truth("benchDoc().querySelector('.ui-container').classList.contains('cc-bagcol-on')"));
    }

    [Fact]
    public void A_bag_column_whose_host_was_lost_is_mounted_again()
    {
        var page = WallWith(Recipes);

        page.Run("var column = fakeBagColumn()");
        page.Frame();
        page.Run("$('cc-bagcol').remove()");
        page.Show(View(Owned("\"plank\":1")));
        page.Frame();

        Assert.Equal(1, page.Number("column.unmounts"));
        Assert.Equal(2, page.Number("column.mounts.length"));
        Assert.True(page.Truth("column.mounts[1].host.isConnected"));
    }

    // ---------------------------------------------------------------- the last recipes made

    [Fact]
    public void Recent_recipes_come_first_newest_first_and_count_once()
    {
        var page = WallWith(Recipes, View(Recent("crate", "plank")));

        Assert.Equal("Recent", page.Text("recentGroup().querySelector('span').textContent"));
        Assert.Equal("crate,plank", page.Text(RecentShown));
        Assert.Equal(7, page.Number("shownTiles().length"));
        Assert.Equal("2", page.Text("wallTiles()[2].parentNode.parentNode.querySelector('em').textContent"));
    }

    [Fact]
    public void A_new_craft_moves_its_recipe_to_the_front_of_recent()
    {
        var page = WallWith(Recipes, View(Recent("crate", "plank")));

        page.Show(View(Recent("rope", "crate")));
        page.Frame();

        Assert.Equal("rope,crate", page.Text(RecentShown));
    }

    [Fact]
    public void Recent_hides_while_the_list_is_filtered_and_comes_back()
    {
        var page = WallWith(Recipes, View(Recent("crate")));

        page.Press("wallControl('filter', 'data-filter', 'unlocked')");
        page.Frame();
        Assert.Equal("none", page.Text("recentGroup().style.display"));

        page.Press("wallControl('filter', 'data-filter', 'all')");
        page.Frame();
        Assert.Equal("crate", page.Text(RecentShown));
        Assert.NotEqual("none", page.Text("recentGroup().style.display"));
    }

    [Fact]
    public void Picking_a_recent_recipe_marks_both_of_its_icons()
    {
        var page = WallWith(Recipes, View(Recent("crate")));

        page.Press("recentGroup().querySelectorAll('.cc-ic')[0]");
        page.Frame();

        Assert.Equal(2, page.Number("wallTiles().filter(function (t) { return t.classList.contains('sel'); }).length"));
    }

    [Fact]
    public void With_nothing_made_yet_there_is_no_recent_group()
    {
        Assert.True(WallWith(Recipes).Truth("recentGroup() === null"));
    }

    private const string RecentShown = "recentGroup().querySelectorAll('.cc-ic').map(function (t) { return t.getAttribute('data-key'); }).join(',')";

    private static string Recent(params string[] keys) => "{\"owned\":{},\"recent\":[" + string.Join(",", keys.Select(key => "\"" + key + "\"")) + "]}";

    /// <summary>A bench showing the wall over these recipes, drawn once.</summary>
    private static PageScript WallWith(string recipes, string? view = null)
    {
        var page = new PageScript();

        page.OpenBench();
        page.Show(view ?? View(Owned("")));
        page.RecipeMsg(recipes);
        page.Frame();

        return page;
    }

    // ---------------------------------------------------------------- the icon size slider

    [Fact]
    public void The_slider_starts_at_the_saved_size_and_the_icons_have_it()
    {
        var page = WallWith("manyRecipes(10)");

        page.Show(IconView(150));
        page.Frame();

        Assert.Equal("150", page.Text("$('cc-wsizer').value"));
        Assert.Equal("1.5", IconScale(page));
        Assert.Equal("Icon size: 150%", page.Text("benchDoc().querySelector('.cc-wsize').getAttribute('data-slip-tip')"));
    }

    [Fact]
    public void Dragging_the_slider_resizes_at_once_without_drawing_tiles_and_saves_when_let_go()
    {
        var page = WallWith("manyRecipes(60)");

        page.Run("resetTouched()");
        page.Run("typeInto($('cc-wsizer'), '130')");

        Assert.Equal("1.3", IconScale(page));
        Assert.Equal(0, page.Number("tilesTouched()"));
        Assert.Empty(page.Posted.OfType<PageCommand.IconSize>());

        page.Run("fire($('cc-wsizer'), 'change')");

        Assert.Equal(new[] { new PageCommand.IconSize(130) }, page.Posted.OfType<PageCommand.IconSize>());
    }

    [Fact]
    public void A_view_sent_during_a_drag_does_not_pull_the_slider_back()
    {
        var page = WallWith("manyRecipes(10)");

        page.Run("typeInto($('cc-wsizer'), '180')");
        page.Show(View(Owned("\"r1\":3")));
        page.Frame();

        Assert.Equal("1.8", IconScale(page));
        Assert.Equal("180", page.Text("$('cc-wsizer').value"));
    }

    [Fact]
    public void Small_icons_keep_their_marks_readable()
    {
        var page = WallWith("manyRecipes(10)");

        page.Run("typeInto($('cc-wsizer'), '75')");

        Assert.Equal("0.75", IconScale(page));
        Assert.Equal("1", page.Text("$('cc-wall').style.getPropertyValue('--ccm')"));
    }

    [Fact]
    public void Only_the_smallest_icons_get_smaller_marks()
    {
        var page = WallWith("manyRecipes(10)");

        page.Run("typeInto($('cc-wsizer'), '75')");
        Assert.True(page.Truth("$('cc-wall').classList.contains('cc-small')"));

        page.Run("typeInto($('cc-wsizer'), '100')");
        Assert.False(page.Truth("$('cc-wall').classList.contains('cc-small')"));
    }

    [Fact]
    public void A_click_that_leaves_the_size_as_it_was_gives_the_keys_back_to_the_game()
    {
        var page = WallWith("manyRecipes(10)");

        page.Run("$('cc-wsizer').focus()");
        Assert.Equal("cc-wsizer", page.Text("benchDoc().activeElement.id"));

        page.Run("fire($('cc-wsizer'), 'mouseup')");
        page.Run("advance(1)");

        Assert.False(page.Truth("benchDoc().activeElement === $('cc-wsizer')"));
        Assert.Empty(page.Posted.OfType<PageCommand.IconSize>());
    }

    [Fact]
    public void The_slider_covers_the_sizes_the_plugin_takes()
    {
        var page = WallWith("manyRecipes(1)");

        Assert.Equal(IconSizes.Smallest, page.Number("$('cc-wsizer').min"));
        Assert.Equal(IconSizes.Biggest, page.Number("$('cc-wsizer').max"));
    }

    private static string IconScale(PageScript page) => page.Text("$('cc-wall').style.getPropertyValue('--cci')");

    private static string IconView(int percent) =>
        HubView.Build(new Dictionary<string, string>(), Array.Empty<QueueEntry>(), false, "", NoKeep, wall: Owned(""), iconSize: percent);

    /// <summary>The wall part of the plugin's view with these owned counts (JSON pairs without braces).</summary>
    private static string Owned(string pairs) => "{\"owned\":{" + pairs + "}}";

    private static string View(string? wall, KeepView? keep = null, IReadOnlyDictionary<string, string>? marks = null) =>
        HubView.Build(marks ?? new Dictionary<string, string>(), Array.Empty<QueueEntry>(), false, "", keep ?? NoKeep, wall: wall);
}
