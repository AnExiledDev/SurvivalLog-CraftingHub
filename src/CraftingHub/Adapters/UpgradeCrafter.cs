using System.Collections.Generic;
using ExiledToolkit.Upgrades;

namespace CraftingHub.Adapters;

/// <summary>Gives the Toolkit's furniture upgrade screen its button that queues missing materials at the workbench.</summary>
internal sealed class UpgradeCrafter : IUpgradeCrafter
{
    private readonly HubSession _session;
    private readonly PartLocks _locks;

    public UpgradeCrafter(HubSession session, PartLocks locks)
    {
        _session = session;
        _locks = locks;
    }

    public bool CanCraft(int itemId) => _locks.CanCraft(itemId);

    public bool IsQueued(string id) => _session.IsUpgradeQueued(id);

    public void Queue(UpgradeOrder order) => _session.QueueUpgrade(order.Id, order.Name, () => Costs(order));

    private static IReadOnlyDictionary<int, int>? Costs(UpgradeOrder order)
    {
        if (order.StillNeeds() is not { } materials) return null;

        var costs = new Dictionary<int, int>();

        foreach (var material in materials) costs[material.Id] = costs.GetValueOrDefault(material.Id) + material.Count;

        return costs;
    }
}
