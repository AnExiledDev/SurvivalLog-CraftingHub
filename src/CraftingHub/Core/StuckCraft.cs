namespace CraftingHub.Core;

/// <summary>
/// Notices a workbench screen that says a craft is under way when its bench has none. The game drops a craft whose
/// materials are gone by the time it finishes, and never tells the screen. Until the workbench is opened again the
/// screen then ignores recipe clicks and the Craft button.
/// It only counts after the bench was seen running the craft. For a friend in a Multiplayer game the host runs the
/// craft, so the friend's bench has nothing going the whole time and nothing is stuck.
/// </summary>
public sealed class StuckCraft
{
    /// <summary>The screen hears of a finished craft just after the bench does, so a short gap is normal.</summary>
    public const double GraceSeconds = 1;

    private bool _hasRun;
    private double? _since;
    private long _benchId;

    /// <summary>True once the screen of this bench has been wrong for the whole grace time.</summary>
    public bool IsStuck(bool screenSaysMaking, bool isBenchIdle, long benchId, double now)
    {
        if (!screenSaysMaking || _benchId != benchId)
        {
            _hasRun = false;
            _since = null;
            _benchId = benchId;
        }

        if (!screenSaysMaking) return false;

        if (!isBenchIdle)
        {
            _hasRun = true;
            _since = null;

            return false;
        }

        if (!_hasRun) return false;

        _since ??= now;

        return now - _since >= GraceSeconds;
    }
}
