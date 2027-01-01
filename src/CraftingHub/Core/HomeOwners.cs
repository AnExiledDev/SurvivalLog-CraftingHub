using System.Collections.Generic;

namespace CraftingHub.Core;

public static class HomeOwners
{
    /// <summary>
    /// The home storages to add to the workbench's linked list: not already linked, not the bench itself, and not
    /// "no owner" (0), so the game never counts one storage's items twice.
    /// </summary>
    public static List<long> ToAdd(IReadOnlyList<long> linked, IReadOnlyList<long> home, IReadOnlyList<long> excluded) =>
        ToAdd(linked, home, excluded, new HashSet<long>(), new List<long>());

    /// <summary>
    /// The same, written into the caller's buffers, which are emptied first: the game asks for the linked list many
    /// times in one refresh, and reusing the buffers keeps each ask from allocating. The lists are walked by index,
    /// since a foreach over a list passed as an interface makes a new enumerator, and here that was one per storage.
    /// </summary>
    public static List<long> ToAdd(IReadOnlyList<long> linked, IReadOnlyList<long> home, IReadOnlyList<long> excluded, HashSet<long> seen, List<long> added)
    {
        seen.Clear();
        added.Clear();

        for (var i = 0; i < linked.Count; i++) seen.Add(linked[i]);

        for (var i = 0; i < home.Count; i++)
        {
            var owner = home[i];

            if (owner == 0 || Contains(excluded, owner) || !seen.Add(owner)) continue;

            added.Add(owner);
        }

        return added;
    }

    private static bool Contains(IReadOnlyList<long> owners, long owner)
    {
        for (var i = 0; i < owners.Count; i++)
        {
            if (owners[i] == owner) return true;
        }

        return false;
    }
}
