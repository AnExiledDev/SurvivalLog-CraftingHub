using System;
using System.Collections.Generic;
using System.Linq;
using CraftingHub.Core;
using Xunit;

namespace CraftingHub.Tests;

public class UpgradeQueueTests
{
    private readonly CraftQueue _queue = new();
    private readonly UpgradeQueue _upgrades = new();

    [Fact]
    public void Two_upgrades_are_queued_for_what_they_need_together_less_what_is_at_home()
    {
        Ask("lamp", (Bench.Rope, 2));
        Ask("soil", (Bench.Rope, 3));

        Place(Bench.Mats((Bench.Rope, 1), (Bench.Fibre, 30)));

        Assert.Equal(new[] { ("rope", 4) }, Orders());
    }

    [Fact]
    public void A_part_used_up_by_another_order_is_made_again()
    {
        // The crate eats the 4 planks at home, so the 4 the upgrade needs have to be made as well.
        Ask("shelf", (Bench.Plank, 4), (Bench.Crate, 1));

        Place(Bench.Mats((Bench.Plank, 4), (Bench.Rope, 1), (Bench.Log, 10)));

        Assert.Equal(4, After(Bench.Mats((Bench.Plank, 4), (Bench.Rope, 1), (Bench.Log, 10))).GetValueOrDefault(Bench.Plank));
        Assert.Contains(("crate", 1), Orders());
    }

    [Fact]
    public void What_the_queue_already_makes_is_not_queued_again()
    {
        _queue.Add("rope", "Rope", 2);
        Ask("lamp", (Bench.Rope, 2));

        Place(Bench.Mats((Bench.Fibre, 30)));

        Assert.Equal(new[] { ("rope", 2) }, Orders());
        Assert.True(IsQueued("lamp"));
    }

    [Fact]
    public void Orders_with_no_materials_go_last_because_the_queue_stops_there()
    {
        Ask("lamp", (Bench.Rope, 1), (Bench.Plank, 2));

        Place(Bench.Mats((Bench.Log, 5)));

        Assert.Equal(new[] { ("plank", 1), ("rope", 1) }, Orders());
    }

    [Fact]
    public void A_material_without_a_recipe_is_left_out()
    {
        Ask("lamp", (Bench.Nail, 5), (Bench.Rope, 1));

        Place(Bench.Mats((Bench.Fibre, 3)));

        Assert.Equal(new[] { ("rope", 1) }, Orders());
    }

    [Fact]
    public void Materials_made_for_the_first_upgrade_are_not_counted_for_the_second()
    {
        Ask("lamp", (Bench.Rope, 2));
        Place(Bench.Mats((Bench.Fibre, 30)));
        _queue.Progress(_queue.Head!.Value.Id, 2);

        Ask("soil", (Bench.Rope, 3));
        Place(Bench.Mats((Bench.Fibre, 24), (Bench.Rope, 2)));

        Assert.Equal(new[] { ("rope", 3) }, Orders());
    }

    [Fact]
    public void An_upgrade_that_was_bought_is_forgotten()
    {
        var isBought = false;

        _upgrades.Add("lamp", () => isBought ? null : Bench.Mats((Bench.Rope, 2)));
        isBought = true;
        Place(Bench.Mats((Bench.Fibre, 30)));

        Assert.Empty(Orders());
        Assert.False(_upgrades.HasWaiting);
        Assert.False(IsQueued("lamp"));
    }

    [Fact]
    public void Emptying_the_queue_does_not_bring_its_orders_back_with_the_next_upgrade()
    {
        Ask("lamp", (Bench.Rope, 2));
        Place(Bench.Mats((Bench.Fibre, 30)));
        _queue.Clear();
        _upgrades.QueueCleared();

        Assert.False(IsQueued("lamp"));

        Ask("soil", (Bench.Plank, 2));
        Place(Bench.Mats((Bench.Fibre, 30), (Bench.Log, 5)));

        Assert.Equal(new[] { ("plank", 1) }, Orders());
    }

    [Fact]
    public void Taking_an_order_out_drops_the_upgrade_it_was_for()
    {
        Ask("lamp", (Bench.Rope, 2));
        Place(Bench.Mats((Bench.Fibre, 30)));
        _queue.Remove(_queue.Head!.Value.Id);
        _upgrades.OrderRemoved("rope");

        Ask("soil", (Bench.Plank, 2));
        Place(Bench.Mats((Bench.Fibre, 30), (Bench.Log, 5)));

        Assert.Equal(new[] { ("plank", 1) }, Orders());
    }

    [Fact]
    public void An_upgrade_shows_as_queued_until_its_orders_are_done()
    {
        Assert.False(IsQueued("lamp"));

        Ask("lamp", (Bench.Rope, 2));
        Assert.True(IsQueued("lamp"));

        Place(Bench.Mats((Bench.Fibre, 30)));
        Assert.True(IsQueued("lamp"));

        _queue.Progress(_queue.Head!.Value.Id, 2);
        Assert.False(IsQueued("lamp"));
    }

    [Fact]
    public void Nothing_is_queued_on_a_guess_when_the_home_cannot_be_counted()
    {
        Ask("lamp", (Bench.Rope, 2));

        _upgrades.Place(_queue, Bench.Book(), Bench.Mats((Bench.Fibre, 30)), _ => null, Array.Empty<KeepTarget>(), 4);

        Assert.Empty(Orders());
        Assert.True(_upgrades.HasWaiting);
    }

    private void Ask(string id, params (int Id, int Count)[] needs) => _upgrades.Add(id, () => Bench.Mats(needs));

    private void Place(Dictionary<int, int> stock) => _upgrades.Place(_queue, Bench.Book(), stock, _ => stock, Array.Empty<KeepTarget>(), 4);

    private bool IsQueued(string id) => _upgrades.IsQueued(id, _queue.Entries);

    private IReadOnlyDictionary<int, int> After(Dictionary<int, int> stock) => QueueForecast.Left(_queue.Entries, Bench.Book(), stock, Array.Empty<KeepTarget>(), 4);

    private (string, int)[] Orders() => _queue.Entries.Select(order => (order.Key, order.Crafts)).ToArray();
}
