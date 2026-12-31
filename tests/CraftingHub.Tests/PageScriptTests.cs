using CraftingHub.Core;
using Xunit;

namespace CraftingHub.Tests;

/// <summary>
/// How the workbench screen page.js draws behaves in the player's hands: typing, picking, colors, the queue, tooltips and
/// sizes. What a draw costs and how the bag column is used are in <see cref="IconWallTests"/>.
/// </summary>
public class PageScriptTests
{
    // The game's recipe objects as ToolTable.html receives them: plank and torch can be made now, crate needs parts
    // first, rope is short, shirt is locked. Torch's group is not one of the page's own, so it is listed under "other".
    private const string Recipes = """
        [
          { recipeKey: 'plank', name: 'Plank', icon: 'plank.png', canCraft: true, noteCategory: 1,
            materialsJson: '[{"icon":"log.png","name":"Log","need":1,"have":5,"hasEnough":true}]' },
          { recipeKey: 'rope', name: 'Rope', icon: 'rope.png', canCraft: false, noteCategory: 1,
            materialsJson: '[{"icon":"fibre.png","name":"Fibre","need":3,"have":1,"hasEnough":false}]' },
          { recipeKey: 'crate', name: 'Crate', icon: 'crate.png', canCraft: false, noteCategory: 2,
            materialsJson: '[{"name":"Plank","need":4,"have":0,"hasEnough":false,"sub":"plank"},{"name":"Rope","need":1,"have":0,"hasEnough":false,"sub":"rope"}]' },
          { recipeKey: 'shirt', name: 'Shirt', icon: 'shirt.png', canCraft: false, craftLocked: true, craftLockText: 'Needs a loom', noteCategory: 3,
            materialsJson: '[{"name":"Fibre","need":6,"have":1,"hasEnough":false}]' },
          { recipeKey: 'torch', name: 'Torch', icon: 'torch.png', canCraft: true, isNew: true, noteCategory: 9,
            materialsJson: '[{"name":"Log","need":1,"have":5,"hasEnough":true}]' }
        ]
        """;

    private static readonly Dictionary<string, string> Marks = new() { ["crate"] = "Makes first: Plank ×2" };
    private static readonly KeepView NoKeep = new(false, Array.Empty<KeepTarget>(), new Dictionary<string, int>());

    private static readonly QueueEntry[] TwoOrders = { new("crate", "Crate", 2, Id: 4), new("rope", "Rope", 1, Id: 9) };

    private static readonly QueueOutlook TwoOrdersOutlook = new(
        new[] { new OrderOutlook(4, OrderState.Ready, "Ready"), new OrderOutlook(9, OrderState.Short, "Short: Fibre x2") },
        new[] { new MaterialTotal(Bench.Fibre, "Fibre", 3, 1, 2), new MaterialTotal(Bench.Log, "Log", 2, 5, 0) },
        "Heads up: Rope is short of Fibre x2. The queue will stop there.");

    // ---------------------------------------------------------------- the recipe list

    [Fact]
    public void Search_finds_a_recipe_by_its_name_or_by_one_of_its_materials()
    {
        var page = BenchWithRecipes();

        Search(page, "torch");
        Assert.Equal("torch", Shown(page));

        Search(page, "FIBRE");
        Assert.Equal("rope,shirt", Shown(page));
    }

    [Fact]
    public void A_search_with_no_match_says_so()
    {
        var page = BenchWithRecipes();

        Search(page, "anvil");

        Assert.Equal("", Shown(page));
        Assert.Contains("No recipes match \"anvil\".", page.Text("$('cc-wlist').textContent"));
    }

    [Fact]
    public void The_search_text_its_focus_and_the_scroll_survive_the_game_redrawing_its_list()
    {
        var page = BenchWithRecipes();

        page.Run("$('cc-wsearch').focus(); var searchBox = $('cc-wsearch')");
        Search(page, "plan");
        page.Run("$('cc-wlist').scrollTop = 120");
        page.RecipeMsg(Recipes.Replace("\"have\":5", "\"have\":4"));
        page.Frame();

        Assert.True(page.Truth("searchBox === $('cc-wsearch')"));
        Assert.Equal("plan", page.Text("$('cc-wsearch').value"));
        Assert.True(page.Truth("benchDoc().activeElement === $('cc-wsearch')"));
        Assert.Equal(120, page.Number("$('cc-wlist').scrollTop"));
        Assert.Equal("plank,crate", Shown(page));
    }

    [Fact]
    public void A_new_search_or_filter_starts_the_list_from_the_top()
    {
        var page = BenchWithRecipes();

        page.Run("$('cc-wlist').scrollTop = 120");
        Search(page, "r");
        Assert.Equal(0, page.Number("$('cc-wlist').scrollTop"));

        page.Run("$('cc-wlist').scrollTop = 120");
        page.Press("wallControl('filter', 'data-filter', 'can')");
        Assert.Equal(0, page.Number("$('cc-wlist').scrollTop"));
    }

    [Fact]
    public void Clearing_the_search_shows_everything_and_keeps_the_box_ready_to_type()
    {
        var page = BenchWithRecipes();

        Search(page, "torch");
        page.Press("wallControl('clear-search')");
        page.Frame();

        Assert.Equal("plank,rope,crate,shirt,torch", Shown(page));
        Assert.Equal("", page.Text("$('cc-wsearch').value"));
        Assert.True(page.Truth("benchDoc().activeElement === $('cc-wsearch')"));
    }

    [Fact]
    public void The_search_box_asks_for_the_input_method_while_it_has_focus_so_typing_does_not_move_the_player()
    {
        var page = BenchWithRecipes();

        page.Run("$('cc-wsearch').focus()");
        Assert.Equal("""{"focused":true,"ime":true}""", page.Text("JSON.stringify(sentActions('SEARCH_FOCUS').slice(-1)[0].data)"));

        page.Run("$('cc-wsearch').blur()");
        Assert.Equal("""{"focused":false,"ime":false}""", page.Text("JSON.stringify(sentActions('SEARCH_FOCUS').slice(-1)[0].data)"));
    }

    [Fact]
    public void Closing_the_bench_while_typing_gives_the_game_its_keys_back()
    {
        var page = BenchWithRecipes();

        page.Run("$('cc-wsearch').focus(); closeBench()");

        Assert.Equal("""{"focused":false,"ime":false}""", page.Text("JSON.stringify(sentActions('SEARCH_FOCUS').slice(-1)[0].data)"));
    }

    [Fact]
    public void Keys_typed_into_the_search_never_reach_the_games_key_handling_and_enter_leaves_the_box()
    {
        var page = BenchWithRecipes();

        page.Run("var heard = 0; benchDoc().body.addEventListener('keydown', function () { heard += 1; })");
        page.Run("$('cc-wsearch').focus(); fire($('cc-wsearch'), 'keydown', { key: 'e' })");
        Assert.Equal(0, page.Number("heard"));
        Assert.True(page.Truth("benchDoc().activeElement === $('cc-wsearch')"));

        page.Run("fire($('cc-wsearch'), 'keydown', { key: 'Enter' })");
        Assert.False(page.Truth("benchDoc().activeElement === $('cc-wsearch')"));
    }

    [Theory]
    [InlineData("{ key: 'Enter', isComposing: true }")]
    [InlineData("{ key: 'Enter', keyCode: 229 }")]
    public void Enter_that_picks_a_word_in_the_input_method_stays_in_the_search_box(string key)
    {
        var page = BenchWithRecipes();

        page.Run($"$('cc-wsearch').focus(); fire($('cc-wsearch'), 'keydown', {key})");

        Assert.True(page.Truth("benchDoc().activeElement === $('cc-wsearch')"));
    }

    [Fact]
    public void The_list_shows_what_the_game_sends_after_each_redraw()
    {
        var page = BenchWithRecipes();

        page.RecipeMsg("[{ recipeKey: 'rope', name: 'Rope', canCraft: true, noteCategory: 1, materialsJson: '[]' }]");
        page.Frame();

        Assert.Equal("rope", Shown(page));
        Assert.True(page.Truth("wallTile('rope').classList.contains('k-now')"));
    }

    [Fact]
    public void A_category_shows_only_its_own_recipes_and_all_brings_the_rest_back()
    {
        var page = BenchWithRecipes();

        page.Press("wallControl('group', 'data-group', '2')");
        page.Frame();
        Assert.Equal("crate", Shown(page));

        page.Press("wallControl('group', 'data-group', '-1')");
        page.Frame();
        Assert.Equal("plank,rope,crate,shirt,torch", Shown(page));
    }

    [Fact]
    public void A_category_with_no_recipes_has_no_button()
    {
        var page = BenchWithRecipes();

        Assert.Equal("", page.Text("wallControl('group', 'data-group', '2').style.display"));
        Assert.Equal("none", page.Text("wallControl('group', 'data-group', '7').style.display"));
    }

    [Fact]
    public void Each_filter_counts_every_recipe_of_its_kind_and_shows_only_those()
    {
        var page = BenchWithRecipes();

        Assert.Equal("5", FilterCount(page, "all"));
        Assert.Equal("3", FilterCount(page, "can"));
        Assert.Equal("0", FilterCount(page, "fav"));
        Assert.Equal("4", FilterCount(page, "unlocked"));

        page.Press("wallControl('filter', 'data-filter', 'unlocked')");
        page.Frame();

        Assert.Equal("plank,rope,crate,torch", Shown(page));
    }

    [Fact]
    public void A_favorite_goes_through_the_games_own_star_and_joins_the_favorites()
    {
        var page = BenchWithRecipes();

        Pick(page, "rope");
        page.Press("wallControl('fav')");
        page.Frame();

        Assert.Equal("""{"recipeKey":"rope","fav":true}""", page.Text("JSON.stringify(sentActions('RECIPE_FAV')[0].data)"));
        Assert.True(page.Truth("wallTile('rope').classList.contains('fav')"));

        page.Press("wallControl('filter', 'data-filter', 'fav')");
        page.Frame();

        Assert.Equal("rope", Shown(page));
    }

    [Fact]
    public void A_recipe_the_game_calls_new_is_marked_on_its_icon()
    {
        var page = BenchWithRecipes();

        Assert.True(page.Truth("wallTile('torch').classList.contains('new')"));
        Assert.False(page.Truth("wallTile('plank').classList.contains('new')"));
    }

    [Fact]
    public void With_Stacking_a_recipe_whose_materials_are_all_owned_can_be_made_even_when_the_game_says_not()
    {
        const string owned = "[{ recipeKey: 'rope', name: 'Rope', canCraft: false, noteCategory: 1, _mats: [{ id: 3, name: 'Fibre', need: 3, have: 9, hasEnough: true }] }]";
        var page = BenchWithRecipes();

        page.RecipeMsg(owned);
        page.Frame();
        Assert.True(page.Truth("wallTile('rope').classList.contains('k-short')"));

        page.Show(View(takesUnits: true));
        page.Frame();
        Assert.True(page.Truth("wallTile('rope').classList.contains('k-now')"));
    }

    // ---------------------------------------------------------------- the picked recipe

    [Fact]
    public void The_details_count_what_is_held_from_the_joined_material_list_when_the_fixed_list_carries_no_counts()
    {
        // The page joins the fixed list (materialsJson: no have, no hasEnough) with the counts sent apart into _mats.
        var page = BenchWithRecipes();

        page.RecipeMsg("""[{ recipeKey: 'plank', name: 'Plank', canCraft: true, noteCategory: 1, materialsJson: '[{"id":1,"name":"Log","need":2}]', _mats: [{ id: 1, name: 'Log', need: 2, have: 7, hasEnough: true }] }]""");
        page.Frame();
        Pick(page, "plank");

        Assert.Contains("Log7/2", Details(page));
    }

    [Fact]
    public void The_amount_scales_the_materials_and_never_goes_below_one()
    {
        var page = BenchWithRecipes();

        Pick(page, "plank");
        page.Press("wallControl('amt-less')");
        page.Frame();
        Assert.Contains("Log5/1", Details(page));

        page.Press("wallControl('amt-more')");
        page.Press("wallControl('amt-more')");
        page.Frame();
        Assert.Contains("Log5/3", Details(page));

        Pick(page, "torch");
        Assert.Contains("Log5/1", Details(page));
    }

    [Fact]
    public void A_locked_recipe_says_why_and_cannot_be_laid_on_the_bench_or_queued()
    {
        var page = BenchWithRecipes();

        Pick(page, "shirt");

        Assert.Contains("Needs a loom", Details(page));
        Assert.True(page.Truth("wallControl('craft').disabled && wallControl('add').disabled"));
        Assert.Equal(0, page.Number("sentActions('RECIPE_CLICK').length"));
    }

    [Fact]
    public void A_recipe_is_not_laid_on_the_bench_by_hand_while_the_queue_holds_it()
    {
        var page = BenchWithRecipes();

        page.Show(View(TwoOrders, isRunning: true, outlook: TwoOrdersOutlook, activeOrderId: 4));
        page.Frame();
        Pick(page, "plank");

        Assert.Equal(0, page.Number("sentActions('RECIPE_CLICK').length"));
        Assert.True(page.Truth("wallControl('craft').disabled"));
        Assert.False(page.Truth("wallControl('add').disabled"));
    }

    [Fact]
    public void A_recipe_that_makes_several_says_how_many_on_its_picture()
    {
        var page = BenchWithRecipes();

        page.Show(View(yields: new Dictionary<string, int> { ["plank"] = 4 }));
        page.Frame();
        Pick(page, "plank");

        Assert.Equal("x4", page.Text("benchDoc().querySelector('.cc-wplate').querySelector('em').textContent"));
    }

    [Fact]
    public void The_bell_line_keeps_more_or_less_of_the_picked_recipe()
    {
        var page = BenchWithRecipes();

        page.Show(View(keep: new KeepView(true, Array.Empty<KeepTarget>(), new Dictionary<string, int> { ["plank"] = 2 })));
        page.Frame();
        Pick(page, "plank");
        page.Press("wallControl('keep-more')");
        page.Press("wallControl('keep-less')");

        Assert.Equal(new[] { new PageCommand.Keep("plank", 3), new PageCommand.Keep("plank", 1) }, page.Posted.OfType<PageCommand.Keep>());
    }

    // ---------------------------------------------------------------- the materials tab

    [Fact]
    public void The_materials_tab_lists_what_the_whole_queue_takes_and_counts_the_short_ones()
    {
        var page = BenchWithRecipes();

        page.Show(View(TwoOrders, outlook: TwoOrdersOutlook));
        page.Frame();
        Assert.Equal("1", page.Text("wallControl('side', 'data-side', 'materials').querySelector('b').textContent"));

        page.Press("wallControl('side', 'data-side', 'materials')");
        page.Frame();

        Assert.Equal("Fibre1/3,Log5/2", page.Text("$('cc-wdet').querySelectorAll('.cc-wln').map(function (line) { return line.textContent; }).join(',')"));
        Assert.Equal("no,ok", page.Text("$('cc-wdet').querySelectorAll('.cc-wln').map(function (line) { return line.querySelector('b').className; }).join(',')"));
    }

    [Fact]
    public void With_nothing_queued_the_materials_tab_says_so_and_has_no_count()
    {
        var page = BenchWithRecipes();

        page.Press("wallControl('side', 'data-side', 'materials')");
        page.Frame();

        Assert.Contains("Nothing", Details(page));
        Assert.Equal("", page.Text("wallControl('side', 'data-side', 'materials').querySelector('b').textContent"));
    }

    [Fact]
    public void Kept_items_show_what_the_home_holds_and_can_be_stopped_from_their_own_row()
    {
        var page = BenchWithRecipes();
        var targets = new[] { new KeepTarget(Bench.Rope, "rope", "Rope", 5), new KeepTarget(Bench.Plank, "plank", "Plank", 9) };

        page.Show(View(keep: new KeepView(true, targets, new Dictionary<string, int> { ["rope"] = 5, ["plank"] = 9 }, new Dictionary<int, int> { [Bench.Rope] = 3 })));
        page.Press("wallControl('side', 'data-side', 'materials')");
        page.Frame();

        Assert.Contains("Rope3/5", Details(page));
        Assert.Contains("Plank?/9", Details(page));

        page.Press("$('cc-wdet').querySelectorAll('.cc-wx')[0]");

        Assert.Contains(new PageCommand.Unkeep(Bench.Rope), page.Posted);
    }

    // ---------------------------------------------------------------- the queue

    [Fact]
    public void Each_order_shows_its_crafts_and_where_it_stands()
    {
        var page = BenchWithQueue();

        Assert.Equal(2, page.Number("queueRows().length"));
        Assert.Contains("Crate", page.Text("queueRows()[0].textContent"));
        Assert.Contains("Ready", page.Text("queueRows()[0].textContent"));
        Assert.Contains("Short: Fibre x2", page.Text("queueRows()[1].textContent"));
        Assert.True(page.Truth("queueRows()[1].classList.contains('short')"));
        Assert.Equal("2 orders, 3 crafts", page.Text("$('cc-wqueue').querySelector('.cc-wqsum').textContent"));
    }

    [Fact]
    public void Before_start_the_heads_up_names_where_the_queue_will_stop()
    {
        var page = BenchWithQueue();

        Assert.Contains("Rope is short of Fibre x2", page.Text("$('cc-wqueue').querySelector('.cc-wqnote').textContent"));
        Assert.True(page.Truth("$('cc-wqueue').querySelector('.cc-wqnote').classList.contains('bad')"));
    }

    [Fact]
    public void The_queue_is_started_and_cleared_from_its_own_buttons_which_wait_for_an_order()
    {
        var page = BenchWithRecipes();

        Assert.True(page.Truth("wallControl('q-start').disabled && wallControl('q-clear').disabled"));

        page.Show(View(TwoOrders, outlook: TwoOrdersOutlook));
        page.Frame();
        page.Press("wallControl('q-start')");
        page.Press("wallControl('q-clear')");

        Assert.Equal(new PageCommand[] { new PageCommand.Start(), new PageCommand.Clear() }, Sent(page));
    }

    [Fact]
    public void A_running_queue_offers_stop_instead_of_start()
    {
        var page = BenchWithRecipes();

        page.Show(View(TwoOrders, isRunning: true, outlook: TwoOrdersOutlook, activeOrderId: 4));
        page.Frame();

        Assert.False(page.Truth("!!wallControl('q-start') || !!wallControl('q-clear')"));

        page.Press("wallControl('q-stop')");

        Assert.Equal(new PageCommand[] { new PageCommand.Stop() }, Sent(page));
    }

    [Fact]
    public void A_paused_queue_shows_the_runs_own_word_on_where_it_carries_on()
    {
        var page = BenchWithRecipes();

        page.Show(View(TwoOrders, isRunning: true, isPaused: true, outlook: TwoOrdersOutlook, status: "Paused. Carries on at the bench."));
        page.Frame();

        Assert.Equal("Paused. Carries on at the bench.", page.Text("$('cc-wqueue').querySelector('.cc-wqnote').textContent"));
        Assert.True(page.Truth("$('cc-wqueue').querySelector('.cc-wpill').classList.contains('paused')"));
    }

    [Fact]
    public void An_order_of_a_recipe_that_makes_several_says_how_many_it_makes()
    {
        var page = BenchWithRecipes();

        page.Show(View(TwoOrders, outlook: TwoOrdersOutlook, yields: new Dictionary<string, int> { ["crate"] = 4 }));
        page.Frame();

        Assert.Contains("makes 8", page.Text("queueRows()[0].textContent"));
        Assert.DoesNotContain("makes", page.Text("queueRows()[1].textContent"));
    }

    [Fact]
    public void An_order_the_hub_queued_to_refill_a_kept_item_is_marked()
    {
        var page = BenchWithRecipes();

        page.Show(View(new QueueEntry[] { new("rope", "Rope", 1, IsTopUp: true, Id: 3), new("crate", "Crate", 1, Id: 4) }));
        page.Frame();

        Assert.True(page.Truth("!!queueRows()[0].querySelector('.cc-wqtag')"));
        Assert.False(page.Truth("!!queueRows()[1].querySelector('.cc-wqtag')"));
    }

    [Fact]
    public void The_x_removes_its_own_order_by_id()
    {
        var page = BenchWithQueue();

        page.Press("queueRows()[1].querySelector('.cc-wx')");

        Assert.Equal(new PageCommand[] { new PageCommand.Remove(9) }, Sent(page));
    }

    [Fact]
    public void An_orders_amount_counts_every_click_before_the_redraw_and_never_reaches_zero()
    {
        var page = BenchWithQueue();

        page.Run("var more = wallControl('q-amt-more', 'data-id', '9'); var less = wallControl('q-amt-less', 'data-id', '9')");
        Assert.True(page.Truth("less.disabled"));

        page.Press("more");
        page.Press("more");

        Assert.Equal(new PageCommand[] { new PageCommand.Amount(9, 2), new PageCommand.Amount(9, 3) }, Sent(page));
    }

    [Fact]
    public void Dragging_an_order_by_its_handle_onto_another_moves_it_there()
    {
        var page = BenchWithQueue();

        DragOrder(page, from: 0, onto: 1);
        Assert.True(page.Truth("queueRows()[1].classList.contains('drop')"));

        page.Run("fire(queueRows()[1], 'mouseup'); advance(1)");

        Assert.Equal(new PageCommand[] { new PageCommand.Move(4, 1) }, Sent(page));
        Assert.Equal(0, page.Number("$('cc-wqlist').querySelectorAll('.drop').length + $('cc-wqlist').querySelectorAll('.drag').length"));
    }

    [Fact]
    public void A_drag_dropped_where_it_started_moves_nothing()
    {
        var page = BenchWithQueue();

        DragOrder(page, from: 0, onto: 1);
        page.Run("fire(queueRows()[0], 'mousemove'); fire(queueRows()[0], 'mouseup'); advance(1)");

        Assert.Empty(Sent(page));
    }

    [Theory]
    [InlineData("blurBench()")]
    [InlineData("leavePage()")]
    public void A_drag_that_leaves_the_page_or_its_focus_moves_nothing_on_the_next_release(string leaving)
    {
        var page = BenchWithQueue();

        DragOrder(page, from: 0, onto: 1);
        page.Run(leaving);
        page.Run("fire(queueRows()[1], 'mouseup'); advance(1)");

        Assert.Empty(Sent(page));
    }

    [Fact]
    public void A_redraw_waits_while_the_mouse_is_down_on_the_hub_and_happens_on_release()
    {
        var page = BenchWithQueue();

        page.Run("fire(queueRows()[0].querySelector('.cc-wx'), 'mousedown')");
        page.Show(View(new[] { TwoOrders[1] }));
        page.Frame();
        Assert.Equal(2, page.Number("queueRows().length"));

        page.Run("fire(benchDoc().body, 'mouseup'); advance(1)");
        page.Frame();
        Assert.Equal(1, page.Number("queueRows().length"));
    }

    [Fact]
    public void The_running_orders_bar_follows_the_games_own_craft_progress_and_a_poll_with_no_change_writes_nothing()
    {
        var page = BenchWithRecipes();

        page.Show(View(TwoOrders, isRunning: true, outlook: TwoOrdersOutlook, activeOrderId: 9));
        page.Frame();
        page.Run("$('craft-progress').style.transform = 'scaleX(0.5)'");
        page.Poll();

        Assert.False(page.Truth("!!queueRows()[0].querySelector('.cc-wqbar')"));
        Assert.Equal("scaleX(0.5)", page.Text("queueRows()[1].querySelector('.cc-wqbar').querySelector('i').style.transform"));

        page.Run("var writesBefore = domWrites");
        page.Poll();
        page.Poll();

        Assert.Equal(0, page.Number("domWrites - writesBefore"));
    }

    [Fact]
    public void The_mouse_wheel_over_the_queue_scrolls_it_sideways_and_stops_at_its_ends()
    {
        var page = BenchWithQueue();

        page.Run("var strip = $('cc-wqlist'); strip.scrollWidth = 900; strip.clientWidth = 500; var wheel = fire(strip, 'wheel', { deltaY: 100 })");
        Assert.Equal(100, page.Number("strip.scrollLeft"));
        Assert.True(page.Truth("wheel.defaultPrevented"));

        page.Run("fire(strip, 'wheel', { deltaY: 1000 })");
        Assert.Equal(400, page.Number("strip.scrollLeft"));

        page.Run("strip.scrollWidth = 500; wheel = fire(strip, 'wheel', { deltaY: 100 })");
        Assert.False(page.Truth("wheel.defaultPrevented"));
    }

    [Fact]
    public void A_change_to_the_queue_leaves_the_recipes_and_the_strips_scroll_as_they_are()
    {
        var page = BenchWithQueue();

        page.Run("$('cc-wqlist').scrollLeft = 60; resetTouched()");
        page.Show(View(new[] { TwoOrders[1] }));
        page.Frame();

        Assert.Equal(0, page.Number("tilesTouched()"));
        Assert.Equal(60, page.Number("$('cc-wqlist').scrollLeft"));
    }

    [Fact]
    public void A_craft_the_page_missed_the_start_of_gets_the_games_own_bar_at_the_games_speed()
    {
        var page = BenchWithRecipes();

        // The first queued craft on a bench that has just opened: the game is crafting, the page never started its bar.
        page.Show(View(TwoOrders, isRunning: true, outlook: TwoOrdersOutlook, activeOrderId: 4, craftSpeed: 0.25f));
        page.Poll();
        Assert.Equal(0, page.Number("bench().barStarts"));
        page.Poll();

        Assert.Equal(1, page.Number("bench().barStarts"));
        Assert.Equal(0.25, page.Number("bench().values.currentCraftSpeed"));
        Assert.True(page.Truth("bench().values.lastCraftingState"));
        Assert.Equal("flex", page.Text("$('crafting-overlay').style.display"));
        Assert.Contains(Diagnostics(page), line => line.Text.Contains("crafting false, speed 0, animating false, game speed 0.25"));
    }

    [Fact]
    public void A_craft_the_page_started_at_no_speed_carries_on_at_the_games_speed_without_starting_over()
    {
        var page = BenchWithRecipes();

        page.Run("bench().values.lastCraftingState = true; bench().values.craftAnimationId = 7; bench().values.currentProgress = 0.4");
        page.Show(View(TwoOrders, isRunning: true, outlook: TwoOrdersOutlook, activeOrderId: 4, craftSpeed: 0.5f));
        page.Poll();
        page.Poll();

        Assert.Equal(0.5, page.Number("bench().values.currentCraftSpeed"));
        Assert.Equal(0, page.Number("bench().barStarts"));
        Assert.Equal(7, page.Number("bench().values.craftAnimationId"));
        Assert.True(page.Number("bench().values.currentProgress") >= 0.4);
    }

    [Fact]
    public void A_craft_the_page_is_already_drawing_is_left_alone()
    {
        var page = BenchWithRecipes();

        page.Run("bench().values.lastCraftingState = true; bench().values.currentCraftSpeed = 0.25; bench().values.craftAnimationId = 3");
        page.Show(View(TwoOrders, isRunning: true, outlook: TwoOrdersOutlook, activeOrderId: 4, craftSpeed: 0.25f));
        page.Poll();
        page.Poll();
        page.Poll();

        Assert.Equal(0, page.Number("bench().barStarts"));
        Assert.Empty(Diagnostics(page));
    }

    [Fact]
    public void A_finished_craft_showing_its_result_does_not_get_its_bar_started_again()
    {
        var page = BenchWithRecipes();

        page.Show(View(TwoOrders, isRunning: true, outlook: TwoOrdersOutlook, activeOrderId: 4, craftSpeed: 0.25f));
        page.Run("$('crafting-result-box').style.display = 'block'");
        page.Poll();
        page.Poll();
        page.Poll();

        Assert.Equal(0, page.Number("bench().barStarts"));
        Assert.False(page.Truth("bench().values.lastCraftingState"));
    }

    [Fact]
    public void Without_a_craft_under_way_the_pages_bar_is_left_alone()
    {
        var page = BenchWithRecipes();

        page.Show(View(TwoOrders, isRunning: true, outlook: TwoOrdersOutlook, activeOrderId: 4));
        page.Poll();
        page.Poll();
        page.Poll();

        Assert.Equal(0, page.Number("bench().barStarts"));
        Assert.Empty(Diagnostics(page));
    }

    // ---------------------------------------------------------------- the game's furniture plan button

    [Fact]
    public void A_hub_that_comes_off_puts_the_furniture_plan_button_back_where_the_game_had_it()
    {
        var page = BenchWithRecipes();

        page.Run("benchDoc().createElement = function () { throw new Error('cannot draw'); }");
        page.Show(View(TwoOrders, outlook: TwoOrdersOutlook));
        page.Frame();

        Assert.True(page.Truth("benchDoc().querySelector('.fpx-entry').parentElement === benchDoc().querySelector('.notes-head')"));
        Assert.True(page.Truth("benchDoc().querySelector('.fpx-entry').nextSibling === $('notes-search-btn')"));
    }

    // ---------------------------------------------------------------- when drawing fails

    [Fact]
    public void Until_the_plugin_has_read_the_bench_the_normal_screen_stays()
    {
        var page = new PageScript();

        page.OpenBench();
        page.RecipeMsg(Recipes);
        page.Show(View(wall: null));
        page.Frame();

        Assert.True(page.Truth("$('cc-wroot') === null"));
        Assert.False(page.Truth("benchDoc().querySelector('.combined-panel').classList.contains('cc-walled')"));
    }

    [Fact]
    public void A_hub_that_cannot_draw_gives_the_game_its_own_list_back_and_returns_once_it_can()
    {
        var page = BenchWithRecipes();

        page.Run("benchDoc().createElement = function () { throw new Error('cannot draw'); }");
        page.Show(View(TwoOrders, outlook: TwoOrdersOutlook));
        page.Frame();

        Assert.True(page.Truth("$('cc-wroot') === null"));
        Assert.False(page.Truth("benchDoc().querySelector('.combined-panel').classList.contains('cc-walled')"));

        page.Run("delete benchDoc().createElement");
        page.Poll();
        page.Frame();

        Assert.Equal("plank,rope,crate,shirt,torch", Shown(page));
    }

    [Fact]
    public void A_hub_that_fails_to_draw_every_time_stops_trying_and_says_so_until_something_new_arrives()
    {
        var page = BenchWithRecipes();

        page.Run("var draws = 0; benchDoc().createElement = function () { draws += 1; throw new Error('cannot draw'); }");
        page.Show(View(TwoOrders, outlook: TwoOrdersOutlook));

        for (var i = 0; i < 10; i++)
        {
            page.Frame();
            page.Poll();
        }

        Assert.Equal(2, page.Number("draws"));
        Assert.Contains(Diagnostics(page), line => line.Text.Contains("cannot draw"));
        Assert.True(Diagnostics(page).Count <= 2);

        page.Run("delete benchDoc().createElement");
        page.Poll();
        page.Frame();
        Assert.True(page.Truth("$('cc-wroot') === null"));

        page.Show(View());
        page.Frame();
        Assert.Equal("plank,rope,crate,shirt,torch", Shown(page));
    }

    [Fact]
    public void A_hub_that_keeps_failing_to_draw_leaves_the_bench_in_the_games_panel_instead_of_moving_it_at_every_try()
    {
        var page = BenchWithRecipes();

        page.Run("benchDoc().createElement = function () { throw new Error('cannot draw'); }");
        page.Show(View(TwoOrders, outlook: TwoOrdersOutlook));
        page.Frame();
        // From here most parts could be drawn again, but the search box never can.
        page.Run("benchDoc().createElement = function (tag) { if (tag === 'input') throw new Error('cannot draw'); return FakeDocument.prototype.createElement.call(this, tag); }");
        page.Run("var benchMoves = 0; var bagPanel = benchDoc().querySelector('.backpack-panel'); var bagAppend = bagPanel.appendChild; bagPanel.appendChild = function (child) { benchMoves += 1; return bagAppend.call(this, child); }");
        page.Poll();
        page.Poll();

        Assert.Equal(0, page.Number("benchMoves"));
        Assert.True(page.Truth("benchDoc().querySelector('.combined-panel').contains(benchDoc().querySelector('.workbench-section'))"));
        Assert.True(page.Truth("$('cc-wroot') === null"));
    }

    // ---------------------------------------------------------------- what the script reports to the plugin's log

    [Fact]
    public void A_new_frame_still_on_its_empty_page_is_not_reported_and_a_bench_page_that_stays_without_its_hooks_is_reported_once_per_load()
    {
        var page = new PageScript();

        page.Run("var frame = openBlankFrame()");

        for (var i = 0; i < 5; i++) page.Poll();

        Assert.Empty(Diagnostics(page));

        page.Run("loadBench(frame); delete bench().renderRecipes");

        for (var i = 0; i < 3; i++) page.Poll();

        Assert.Empty(Diagnostics(page));

        page.Poll();

        Assert.Single(Diagnostics(page));
        Assert.Contains("core true", Diagnostics(page)[0].Text);
        Assert.Contains("renderRecipes undefined", Diagnostics(page)[0].Text);

        for (var i = 0; i < 5; i++) page.Poll();

        Assert.Single(Diagnostics(page));

        page.Run("loadBench(frame); delete bench().renderRecipes");

        for (var i = 0; i < 4; i++) page.Poll();

        Assert.Equal(2, Diagnostics(page).Count);
    }

    [Fact]
    public void A_frame_out_of_reach_for_a_moment_is_not_reported_but_one_that_stays_out_of_reach_is_reported_once()
    {
        var page = new PageScript();

        page.Run("var frame = openBlankFrame(); denyFrame(frame)");

        for (var i = 0; i < 3; i++) page.Poll();

        page.Run("allowFrame(frame, null); loadBench(frame)");
        page.Poll();

        Assert.Empty(Diagnostics(page));
        Assert.True(page.Truth("bench().__ccInstalled === true"));

        page.Run("var other = openBlankFrame(); denyFrame(other)");

        for (var i = 0; i < 6; i++) page.Poll();

        Assert.Single(Diagnostics(page));
        Assert.Contains("cannot reach the workbench page", Diagnostics(page)[0].Text);
    }

    // ---------------------------------------------------------------- the plugin driving the bench

    [Fact]
    public void A_queued_recipe_is_laid_on_the_bench_without_moving_the_player_off_the_details()
    {
        var page = BenchWithRecipes();

        Pick(page, "plank");
        page.Show(View(TwoOrders, isRunning: true, outlook: TwoOrdersOutlook, activeOrderId: 4));
        page.Run("window.__craftinghub.act('recipe', 'crate')");
        page.Run("window.__craftinghub.act('craft', 1)");
        page.Run("$('crafting-overlay').style.display = 'flex'");
        page.Poll();
        page.Frame();

        Assert.Equal("crate", page.Text("sentActions('RECIPE_CLICK').slice(-1)[0].data.recipeKey"));
        Assert.False(page.Truth(BenchShown));
        Assert.True(page.Truth("wallTile('plank').classList.contains('sel')"));
    }

    [Fact]
    public void A_craft_that_comes_up_during_a_drag_brings_the_bench_up_only_after_the_drop()
    {
        var page = BenchWithRecipes();

        page.Run("gameDrag(true); $('crafting-overlay').style.display = 'flex'");
        page.Poll();
        Assert.False(page.Truth(BenchShown));

        page.Run("gameDrag(false)");
        page.Poll();
        Assert.True(page.Truth(BenchShown));
    }

    [Fact]
    public void A_queued_craft_sets_the_quantity_and_presses_the_benchs_own_craft_button()
    {
        var page = BenchWithRecipes();

        page.Run("window.__craftinghub.act('craft', 3)");

        Assert.Equal("{\"qty\":3}", page.Text("JSON.stringify(sentActions('CRAFT')[0].data)"));
    }

    [Fact]
    public void A_queued_click_goes_to_the_bench_page_the_hub_is_on_not_one_it_could_not_hook_into()
    {
        var page = new PageScript();

        page.Run("var broken = openBench(); delete broken.renderRecipes; var good = openBench()");
        page.Poll();
        page.Run("window.__craftinghub.act('recipe', 'crate')");

        Assert.Equal(1, page.Number("good.sent.filter(function (e) { return e.action === 'RECIPE_CLICK'; }).length"));
        Assert.Equal(0, page.Number("broken.sent.length"));
    }

    [Fact]
    public void The_poll_finds_a_workbench_opened_later_without_searching_the_page()
    {
        var page = BenchWithRecipes();

        page.Run("var searches = 0; var search = document.querySelectorAll; document.querySelectorAll = function (s) { searches++; return search.call(document, s); }");
        page.Run("var later = openBench()");
        page.Poll();

        Assert.Equal(0, page.Number("searches"));
        Assert.True(page.Truth("later.__ccInstalled === true"));
    }

    [Fact]
    public void A_queued_click_with_no_bench_to_go_to_is_reported_once_and_again_only_after_one_has_worked()
    {
        var page = new PageScript();

        for (var i = 0; i < 3; i++) page.Run("window.__craftinghub.act('craft', 1)");

        Assert.Single(Diagnostics(page));
        Assert.Contains("no workbench page for craft", Diagnostics(page)[0].Text);

        page.OpenBench();
        page.RecipeMsg(Recipes);
        page.Run("window.__craftinghub.act('craft', 1)");

        Assert.Single(Diagnostics(page));

        page.Run("document.body.removeChild(document.querySelector('iframe'))");
        page.Run("window.__craftinghub.act('craft', 1)");
        page.Run("window.__craftinghub.act('craft', 1)");

        Assert.Equal(2, Diagnostics(page).Count);
    }

    // ---------------------------------------------------------------- stamina

    [Fact]
    public void The_queue_says_how_much_stamina_the_player_has_and_how_much_its_orders_take()
    {
        var page = BenchWithRecipes();

        page.Show(View(TwoOrders, outlook: TwoOrdersOutlook, stamina: new StaminaView(20, false, new Dictionary<string, int> { ["crate"] = 5, ["rope"] = 4 })));
        page.Frame();

        Assert.Contains("20", page.Text(StaminaLine + ".textContent"));
        Assert.Contains("14", page.Text(StaminaLine + ".textContent"));
        Assert.False(page.Truth(StaminaLine + ".classList.contains('bad')"));

        page.Show(View(TwoOrders, outlook: TwoOrdersOutlook, stamina: new StaminaView(9, false, new Dictionary<string, int> { ["crate"] = 5, ["rope"] = 4 })));
        page.Frame();

        Assert.True(page.Truth(StaminaLine + ".classList.contains('bad')"));
    }

    [Fact]
    public void Running_out_of_stamina_says_so_beside_the_queue()
    {
        var page = BenchWithRecipes();

        page.Show(View(TwoOrders, stamina: new StaminaView(1, true, new Dictionary<string, int>())));
        page.Frame();

        Assert.Contains("Stamina too low", page.Text("$('cc-wqueue').querySelector('.cc-wqnote').textContent"));
        Assert.True(page.Truth("$('cc-wqueue').querySelector('.cc-wqnote').classList.contains('bad')"));
    }

    [Fact]
    public void The_details_show_the_stamina_the_amount_set_takes()
    {
        var page = BenchWithRecipes();

        page.Show(View(stamina: new StaminaView(20, false, new Dictionary<string, int> { ["plank"] = 3 })));
        page.Frame();
        Pick(page, "plank");
        page.Press("wallControl('amt-more')");
        page.Frame();

        Assert.Contains("6 stamina", Details(page));
    }

    [Fact]
    public void Without_a_stamina_reading_nothing_about_stamina_is_shown()
    {
        var page = BenchWithQueue();

        Pick(page, "plank");

        Assert.Equal("", page.Text(StaminaLine + ".textContent"));
        Assert.DoesNotContain("tamina", Details(page));
    }

    // ---------------------------------------------------------------- tooltips

    [Fact]
    public void Without_Info_Pack_the_hub_shows_its_own_tooltip_after_a_short_wait_and_hides_it_when_the_mouse_moves_off()
    {
        var page = BenchWithRecipes();

        page.Run("fire(wallTile('plank'), 'mouseover', { clientX: 100, clientY: 50 })");
        Assert.True(page.Truth("$('cc-tip') === null"));

        page.Advance(400);
        Assert.Equal("Plank", page.Text("$('cc-tip').textContent"));
        Assert.Equal("", page.Text("$('cc-tip').style.display"));

        page.Run("fire(benchDoc().body, 'mouseover')");
        Assert.Equal("none", page.Text("$('cc-tip').style.display"));
    }

    [Fact]
    public void A_tooltip_left_before_the_wait_is_over_never_shows()
    {
        var page = BenchWithRecipes();

        page.Run("fire(wallTile('plank'), 'mouseover')");
        page.Advance(200);
        page.Run("fire(benchDoc().body, 'mouseover')");
        page.Advance(1000);

        Assert.True(page.Truth("$('cc-tip') === null"));
    }

    [Fact]
    public void With_Info_Pack_drawing_tags_the_hub_leaves_the_tooltip_to_it()
    {
        var page = BenchWithRecipes();

        page.Run("window.__slinfopack = { tags: ['tip'] }; fire(wallTile('plank'), 'mouseover')");
        page.Advance(1000);

        Assert.True(page.Truth("$('cc-tip') === null"));
    }

    private const string PlankIsFurniture = "window.__craftinghub.setFurniture({ plank: { item: 2, lines: [['Size', 'Small'], ['Storage', '6 x 4']] } })";

    [Fact]
    public void Without_Info_Pack_a_furniture_recipe_shows_its_name_and_what_the_furniture_does()
    {
        var page = BenchWithRecipes();

        page.Run(PlankIsFurniture);
        page.Run("fire(wallTile('plank'), 'mouseover', { clientX: 100, clientY: 50 })");
        page.Advance(400);

        Assert.Equal("Plank", page.Text("$('cc-tip').children[0].textContent"));
        Assert.Equal("Size|Small|Storage|6 x 4", page.Text("$('cc-tip').querySelectorAll('.cc-tipl').map(function (row) { return row.children[0].textContent + '|' + row.children[1].textContent; }).join('|')"));
    }

    [Fact]
    public void Furniture_recipes_carry_the_item_id_Info_Pack_looks_up_until_the_setting_is_turned_off()
    {
        var page = BenchWithRecipes();

        page.Run(PlankIsFurniture);
        Assert.Equal("2", page.Text("wallTile('plank').getAttribute('data-slip-item')"));
        Assert.Equal("Plank", page.Text("wallTile('plank').getAttribute('data-slip-tip')"));

        page.Run("window.__craftinghub.setFurniture({})");
        Assert.True(page.Truth("wallTile('plank').getAttribute('data-slip-item') === null"));
    }

    [Fact]
    public void Materials_and_orders_carry_the_item_name_Info_Pack_looks_up()
    {
        var page = BenchWithQueue();

        Pick(page, "plank");

        Assert.Equal("Log", page.Text("$('cc-wdet').querySelector('.cc-wln').getAttribute('data-slip-name')"));
        Assert.Equal("Crate", page.Text("queueRows()[0].querySelector('.cc-wqname').getAttribute('data-slip-name')"));
    }

    [Fact]
    public void A_tip_on_a_workbench_the_game_drew_smaller_to_fit_the_window_still_shows_beside_the_pointer()
    {
        var page = BenchWithRecipes();

        page.Run("benchDoc().body.style.zoom = '0.5'; fire(wallTile('plank'), 'mouseover', { clientX: 100, clientY: 50 })");
        page.Advance(400);

        Assert.Equal("228px", page.Text("$('cc-tip').style.left"));
        Assert.Equal("136px", page.Text("$('cc-tip').style.top"));
    }

    [Fact]
    public void The_page_is_not_refitted_during_a_drag_but_is_once_the_item_is_dropped()
    {
        var page = new PageScript();

        page.OpenBench();
        page.RecipeMsg(Recipes);
        page.Run("gameDrag(true)");
        page.Show(View());
        page.Frame();
        Assert.Equal(0, page.Number("bench().fits"));

        page.Run("gameDrag(false)");
        page.Poll();
        page.Frame();
        Assert.True(page.Number("bench().fits") > 0);
    }

    [Fact]
    public void A_chinese_game_gets_the_screen_in_chinese()
    {
        var page = BenchWithRecipes(isChinese: true);

        Assert.DoesNotMatch("[A-Za-z]{3,}", page.Text("$('cc-wqueue').textContent"));
        Assert.DoesNotMatch("[A-Za-z]{3,}", page.Text("['details', 'bench', 'materials'].map(function (side) { return wallControl('side', 'data-side', side).textContent; }).join(' ')"));
        Assert.DoesNotMatch("[A-Za-z]{3,}", page.Text("['all', 'can', 'fav', 'kept', 'unlocked'].map(function (filter) { return wallControl('filter', 'data-filter', filter).textContent; }).join(' ')"));
        Assert.DoesNotMatch("[A-Za-z]{3,}", page.Text("$('cc-wsearch').placeholder"));
    }

    // ---------------------------------------------------------------- UI size

    /// <summary>The game may run Crafting Hub's script before the Toolkit's; nothing it says to the plugin is lost meanwhile.</summary>
    [Fact]
    public void With_the_hubs_script_first_its_hello_waits_for_the_toolkit_and_then_reaches_the_plugin()
    {
        var page = new PageScript(isToolkitFirst: false);

        Assert.Empty(page.Posted);

        page.LoadToolkit();

        Assert.IsType<PageCommand.Ready>(Assert.Single(page.Posted));
    }

    // ---------------------------------------------------------------- colors

    // The game keeps colored recipes off its list; the plugin sends each dyeable recipe's colors by its plain key.
    private static readonly DyeOption[] ChairColors =
    {
        new("plank", "1,2,90", 90, "#c03030", "Red", 1, 2),
        new("plank", "1,2,91", 91, "#3050c0", "Blue", 1, 0),
    };

    [Fact]
    public void The_view_sends_each_dyeable_recipes_colors_by_its_plain_key()
    {
        var json = View(dyes: ChairColors);

        Assert.Contains("\"dyes\":{\"plank\":[{\"key\":\"1,2,90\",\"dye\":90,\"hex\":\"#c03030\",\"color\":\"Red\",\"need\":1,\"have\":2},", json);
        Assert.Contains("\"dyes\":{}", View());
    }

    [Fact]
    public void A_dyeable_recipe_offers_plain_and_each_color_with_the_dye_on_hand()
    {
        var page = BenchWithColors();

        Pick(page, "plank");

        Assert.Equal(3, page.Number("$('cc-wdet').querySelectorAll('.cc-wdye').length"));
        Assert.True(page.Truth("wallControl('dye', 'data-key', '').classList.contains('on')"));
        Assert.Equal("2", page.Text("wallControl('dye', 'data-key', '1,2,90').textContent"));
        Assert.True(page.Truth("wallControl('dye', 'data-key', '1,2,91').classList.contains('out')"));

        Pick(page, "rope");
        Assert.Equal(0, page.Number("$('cc-wdet').querySelectorAll('.cc-wdye').length"));
    }

    [Fact]
    public void A_picked_color_is_what_is_added_kept_and_laid_on_the_bench()
    {
        var page = BenchWithColors(new KeepView(true, Array.Empty<KeepTarget>(), new Dictionary<string, int>()));

        PickRed(page);
        Assert.Contains("Plank (Red)", Details(page));

        page.Press("wallControl('add')");
        page.Press("wallControl('keep-more')");
        page.Press("wallTile('plank')");

        Assert.Equal(new PageCommand[] { new PageCommand.Add("1,2,90", 1), new PageCommand.Keep("1,2,90", 1) }, Sent(page));
        Assert.Equal("1,2,90", page.Text("sentActions('RECIPE_CLICK').slice(-1)[0].data.recipeKey"));
    }

    [Fact]
    public void Going_back_to_plain_or_losing_the_color_adds_the_plain_recipe()
    {
        var page = BenchWithColors();

        PickRed(page);
        page.Press("wallControl('dye', 'data-key', '')");
        page.Frame();
        page.Press("wallControl('add')");

        PickRed(page);
        page.Show(View());
        page.Frame();
        page.Press("wallControl('add')");

        Assert.Equal(new PageCommand[] { new PageCommand.Add("plank", 1), new PageCommand.Add("plank", 1) }, Sent(page));
    }

    [Fact]
    public void A_color_kept_in_stock_counts_as_kept_on_its_plain_recipe()
    {
        var page = BenchWithColors(new KeepView(true, new[] { new KeepTarget(7, "1,2,90", "Plank (Red)", 4) }, new Dictionary<string, int> { ["1,2,90"] = 4 }));

        Assert.Equal("0/4", page.Text("wallTile('plank').querySelector('em').textContent"));

        page.Press("wallControl('filter', 'data-filter', 'kept')");
        page.Frame();

        Assert.Equal("plank", Shown(page));
    }

    // ---------------------------------------------------------------- helpers

    private const string BenchShown = "benchDoc().querySelector('.combined-panel').classList.contains('cc-wbench')";
    private const string StaminaLine = "$('cc-wqueue').querySelector('.cc-wsta')";

    private static string Shown(PageScript page) => page.Text("shownTiles().map(function (tile) { return tile.getAttribute('data-key'); }).join(',')");

    private static string Details(PageScript page) => page.Text("$('cc-wdet').textContent");

    private static string FilterCount(PageScript page, string filter) => page.Text($"wallControl('filter', 'data-filter', '{filter}').querySelector('b').textContent");

    private static void Search(PageScript page, string text)
    {
        page.Type(text);
        page.Frame();
    }

    private static void Pick(PageScript page, string key)
    {
        page.Press($"wallTile('{key}')");
        page.Frame();
    }

    private static void PickRed(PageScript page)
    {
        Pick(page, "plank");
        page.Press("wallControl('dye', 'data-key', '1,2,90')");
        page.Frame();
    }

    private static void DragOrder(PageScript page, int from, int onto) =>
        page.Run($"fire(queueRows()[{from}].querySelector('.cc-wqh'), 'mousedown'); fire(queueRows()[{onto}], 'mousemove')");

    private static PageScript BenchWithQueue()
    {
        var page = BenchWithRecipes();

        page.Show(View(TwoOrders, outlook: TwoOrdersOutlook));
        page.Frame();

        return page;
    }

    private static PageScript BenchWithColors(KeepView? keep = null)
    {
        var page = new PageScript();

        page.OpenBench();
        page.RecipeMsg(Recipes);
        page.Show(View(keep: keep, dyes: ChairColors));
        page.Frame();

        return page;
    }

    private static PageScript BenchWithRecipes(bool isChinese = false)
    {
        var page = new PageScript();

        if (isChinese) page.Run(Texts.Words.Script(isChinese: true));

        page.OpenBench();
        page.RecipeMsg(Recipes);
        page.Show(View());
        page.Frame();

        return page;
    }

    private static string View(
        IReadOnlyList<QueueEntry>? queue = null,
        bool isRunning = false,
        bool isPaused = false,
        QueueOutlook? outlook = null,
        KeepView? keep = null,
        IReadOnlyDictionary<string, int>? yields = null,
        string status = "",
        long activeOrderId = 0,
        bool takesUnits = false,
        IReadOnlyList<DyeOption>? dyes = null,
        IReadOnlyDictionary<string, string>? marks = null,
        float craftSpeed = 0f,
        StaminaView? stamina = null,
        string? wall = "{\"owned\":{}}") =>
        HubView.Build(marks ?? Marks, queue ?? Array.Empty<QueueEntry>(), isRunning, status, keep ?? NoKeep, isPaused, outlook, yields, activeOrderId, takesUnitsOffStacks: takesUnits, dyes: dyes, craftSpeed: craftSpeed, stamina: stamina, wall: wall);

    /// <summary>What the script asked of the plugin, past its hello and which recipe the details show.</summary>
    private static List<PageCommand> Sent(PageScript page) => page.Posted.Where(command => command is not (PageCommand.Ready or PageCommand.Pick)).ToList();

    /// <summary>What the script wrote to the plugin's log.</summary>
    private static List<PageCommand.Diagnostic> Diagnostics(PageScript page) => page.Posted.OfType<PageCommand.Diagnostic>().ToList();
}
