namespace CraftingHub.Core;

/// <summary>
/// Notices a workbench screen that says a craft is under way when its bench has none. The game drops a craft whose
/// materials are gone by the time it finishes, and never tells the screen. Until the workbench is opened again the
/// screen then ignores recipe clicks and the Craft button.
/// </summary>
public sealed class StuckCraft
{
    /// <summary>The screen hears of a finished craft just after the bench does, so a short gap is normal.</summary>
    public const double GraceSeconds = 1;

    private double? _since;
    private long _benchId;

    /// <summary>True once the screen of this bench has been wrong for the whole grace time.</summary>
    public bool IsStuck(bool screenSaysMaking, bool isBenchIdle, long benchId, double now)
    {
        if (!screenSaysMaking || !isBenchIdle)
        {
            _since = null;

            return false;
        }

        if (_since == null || _benchId != benchId)
        {
            _since = now;
            _benchId = benchId;
        }

        return now - _since >= GraceSeconds;
    }
}
