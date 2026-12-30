namespace CraftingHub.Core;

/// <summary>How big the workbench screen's recipe and material pictures can be, in percent. page.js has the same limits on its slider.</summary>
public static class IconSizes
{
    public const int Smallest = 75;
    public const int Normal = 100;
    public const int Biggest = 200;

    public static bool IsAllowed(int percent) => percent is >= Smallest and <= Biggest;
}
