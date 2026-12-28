using System;
using System.Collections.Generic;
using System.Linq;

namespace CraftingHub.Core;

/// <summary>
/// Furniture upgrades the player asked to craft the missing materials for. They come from the upgrade screen, away from
/// a workbench, and recipes are only known at an open one, so each waits here until <see cref="Place"/> turns it into
/// orders. After that it stays until it is bought, so a second upgrade never counts on the materials made for the
/// first.
/// </summary>
public sealed class UpgradeQueue
{
    /// <summary>Making one material can use up another that is also needed, so the counts are gone over again, this often at most.</summary>
    private const int MaxRounds = 60;

    private readonly List<Upgrade> _upgrades = new();

    public bool HasWaiting => _upgrades.Any(upgrade => !upgrade.IsPlaced);

    /// <param name="stillNeeds">Item id to count of what the upgrade costs, or null once it was bought or its piece is gone.</param>
    public void Add(string id, Func<IReadOnlyDictionary<int, int>?> stillNeeds)
    {
        Remove(id);
        _upgrades.Add(new Upgrade(id, stillNeeds));
    }

    /// <summary>Whether the upgrade waits for a workbench, or the queue still holds an order for one of its materials.</summary>
    public bool IsQueued(string id, IReadOnlyList<QueueEntry> queue) =>
        _upgrades.Find(upgrade => upgrade.Id == id) is { } found && (!found.IsPlaced || queue.Any(order => found.Makes(order.Key)));

    /// <summary>The player took an order out. An upgrade it was for is dropped, so it is not queued again on its own.</summary>
    public void OrderRemoved(string key) => _upgrades.RemoveAll(upgrade => upgrade.Makes(key));

    /// <summary>The player emptied the queue. Upgrades that still wait for a workbench are kept.</summary>
    public void QueueCleared() => _upgrades.RemoveAll(upgrade => upgrade.IsPlaced);

    public void Clear() => _upgrades.Clear();

    /// <summary>
    /// Queues what the upgrades are short of all together, with the parts each order needs ahead of it, and returns
    /// the orders for the materials themselves. What the home holds and what the queue already makes count. Orders the
    /// home has no materials for go last, since the queue stops at them.
    /// </summary>
    /// <param name="stock">Item id to count of the materials the bench crafts from.</param>
    /// <param name="count">Counts items in the home, or null when they cannot be read, and then the upgrades keep waiting.</param>
    public IReadOnlyList<NewOrder> Place(CraftQueue queue, RecipeBook book, IReadOnlyDictionary<int, int> stock, Func<IEnumerable<int>, IReadOnlyDictionary<int, int>?> count,
        IReadOnlyList<KeepTarget> kept, int maxDepth)
    {
        var placed = new List<NewOrder>();
        var needs = Needs();

        if (needs.Count == 0) return placed;

        if (count(needs.Keys) is not { } held) return placed;

        for (var round = 0; round < MaxRounds; round++)
        {
            var left = QueueForecast.Left(queue.Entries, book, stock, kept, maxDepth);
            var orders = Short(needs, held, stock, left, book);

            if (orders.Count == 0) break;

            var next = orders.FirstOrDefault(order => CraftPlanner.Plan(book, left, book.Find(order.Key)!, order.Crafts, maxDepth) is CraftPlan.Ready, orders[0]);

            foreach (var order in QueueForecast.Split(queue.Entries, book, stock, kept, maxDepth, next)) queue.Add(order.Key, order.Name, order.Crafts);

            Count(placed, next);
        }

        foreach (var upgrade in _upgrades) upgrade.Place(book);

        return placed;
    }

    /// <summary>What every upgrade still costs, added up. Ones that were bought, or whose piece is gone, are dropped here.</summary>
    private Dictionary<int, int> Needs()
    {
        var needs = new Dictionary<int, int>();

        foreach (var upgrade in _upgrades.ToList())
        {
            if (upgrade.Ask() is not { } costs)
            {
                _upgrades.Remove(upgrade);

                continue;
            }

            foreach (var (itemId, amount) in costs) needs[itemId] = needs.GetValueOrDefault(itemId) + amount;
        }

        return needs;
    }

    private static List<NewOrder> Short(Dictionary<int, int> needs, IReadOnlyDictionary<int, int> held, IReadOnlyDictionary<int, int> stock, IReadOnlyDictionary<int, int> left, RecipeBook book)
    {
        var orders = new List<NewOrder>();

        foreach (var (itemId, need) in needs)
        {
            // The queue changes the count by what it leaves against what is there now.
            var missing = need - held.GetValueOrDefault(itemId) - (left.GetValueOrDefault(itemId) - stock.GetValueOrDefault(itemId));

            if (missing > 0 && book.ProducerOf(itemId) is { Yield: > 0 } recipe) orders.Add(new NewOrder(recipe.Key, recipe.Name, (missing + recipe.Yield - 1) / recipe.Yield));
        }

        return orders;
    }

    private static void Count(List<NewOrder> placed, NewOrder order)
    {
        var index = placed.FindIndex(known => known.Key == order.Key);

        if (index >= 0) placed[index] = order with { Crafts = placed[index].Crafts + order.Crafts };
        else placed.Add(order);
    }

    private void Remove(string id) => _upgrades.RemoveAll(upgrade => upgrade.Id == id);

    private sealed class Upgrade
    {
        private readonly Func<IReadOnlyDictionary<int, int>?> _stillNeeds;
        private readonly HashSet<string> _recipes = new();
        private IReadOnlyDictionary<int, int>? _needs;

        public Upgrade(string id, Func<IReadOnlyDictionary<int, int>?> stillNeeds)
        {
            Id = id;
            _stillNeeds = stillNeeds;
        }

        public string Id { get; }

        public bool IsPlaced { get; private set; }

        public IReadOnlyDictionary<int, int>? Ask() => _needs = _stillNeeds();

        /// <summary>Whether this recipe makes one of the upgrade's materials. Known once the upgrade was placed.</summary>
        public bool Makes(string recipeKey) => _recipes.Contains(recipeKey);

        public void Place(RecipeBook book)
        {
            IsPlaced = true;

            foreach (var itemId in _needs?.Keys ?? Enumerable.Empty<int>())
            {
                if (book.ProducerOf(itemId) is { } recipe) _recipes.Add(recipe.Key);
            }
        }
    }
}
