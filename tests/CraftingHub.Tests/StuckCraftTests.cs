using CraftingHub.Core;
using Xunit;

namespace CraftingHub.Tests;

/// <summary>The game can drop a craft and leave the workbench screen saying it is still being made.</summary>
public class StuckCraftTests
{
    private const long Bench1 = 1;
    private const long Bench2 = 2;

    private static readonly CraftStep PlankStep = new(Bench.PlankRecipe, 3);
    private static readonly IReadOnlyDictionary<int, int> Empty = new Dictionary<int, int>();

    [Fact]
    public void A_screen_still_making_when_its_bench_has_nothing_going_is_stuck_after_the_grace_time()
    {
        var stuck = new StuckCraft();

        Assert.False(stuck.IsStuck(screenSaysMaking: true, isBenchIdle: false, Bench1, 5));
        Assert.False(stuck.IsStuck(true, true, Bench1, 10));
        Assert.False(stuck.IsStuck(true, true, Bench1, 10.9));
        Assert.True(stuck.IsStuck(true, true, Bench1, 11));
    }

    [Theory]
    [InlineData(true, false)]
    [InlineData(false, true)]
    public void A_craft_under_way_or_an_idle_screen_is_never_stuck(bool screenSaysMaking, bool isBenchIdle)
    {
        var stuck = new StuckCraft();

        Assert.False(stuck.IsStuck(screenSaysMaking, isBenchIdle, Bench1, 0));
        Assert.False(stuck.IsStuck(screenSaysMaking, isBenchIdle, Bench1, 600));
    }

    [Fact]
    public void A_craft_the_host_runs_for_a_friend_is_never_stuck()
    {
        var stuck = new StuckCraft();

        // The friend's bench never shows the craft, only the screen does.
        Assert.False(stuck.IsStuck(screenSaysMaking: true, isBenchIdle: true, Bench1, 0));
        Assert.False(stuck.IsStuck(true, true, Bench1, 600));
    }

    [Fact]
    public void A_craft_seen_earlier_does_not_count_for_the_next_one()
    {
        var stuck = new StuckCraft();

        stuck.IsStuck(true, false, Bench1, 0);
        stuck.IsStuck(screenSaysMaking: false, true, Bench1, 1);
        stuck.IsStuck(true, true, Bench1, 2);
        Assert.False(stuck.IsStuck(true, true, Bench1, 600));
    }

    [Fact]
    public void The_grace_time_starts_over_after_a_craft_starts_and_at_another_bench()
    {
        var stuck = new StuckCraft();

        stuck.IsStuck(true, false, Bench1, 0);
        stuck.IsStuck(true, true, Bench1, 0.1);
        stuck.IsStuck(true, false, Bench1, 0.5);
        Assert.False(stuck.IsStuck(true, true, Bench1, 1.2));
        stuck.IsStuck(true, false, Bench2, 2);
        Assert.False(stuck.IsStuck(true, true, Bench2, 2.1));
        Assert.True(stuck.IsStuck(true, true, Bench2, 3.2));
    }

    [Fact]
    public void A_dropped_craft_is_tried_again_and_a_second_one_stops_the_queue_with_the_order_kept()
    {
        var runner = new QueueRunner();

        runner.Start();

        Assert.IsType<RunnerCommand.Notice>(DropOneCraft(runner, 0));

        var stopped = Assert.IsType<RunnerCommand.Stopped>(DropOneCraft(runner, 10));
        Assert.Contains("Plank", stopped.Reason);
    }

    /// <summary>Plays one craft that the game starts and then drops, and gives back what the runner says about it.</summary>
    private static RunnerCommand DropOneCraft(QueueRunner runner, double at)
    {
        var laidOut = Bench.Mats((Bench.Log, 1));
        var idle = new BenchView(true, false, false, 0, Empty, 0, Bench1);
        var ready = idle with { MaxCrafts = 3, Contents = laidOut, PreviewReady = true };
        var making = ready with { IsBusy = true, IsCrafting = true, BatchActive = true };
        var now = at;

        while (runner.Tick(now < at + 0.2 ? idle : ready, now, Next) is not RunnerCommand.Craft)
        {
            now += 0.1;
            Assert.True(now < at + 5, "the craft was never sent");
        }

        runner.Tick(making, now + 0.1, Next);
        runner.NoteCraftDropped();
        runner.Tick(ready, now + 0.2, Next);

        return runner.Tick(ready, now + 0.3 + QueueRunner.QuietDoneSeconds, Next);
    }

    private static NextStep Next() => new NextStep.Craft(PlankStep, IsTarget: true);
}
