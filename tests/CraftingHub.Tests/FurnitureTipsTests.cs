using CraftingHub.Core;
using Xunit;

namespace CraftingHub.Tests;

/// <summary>What the page is told about the furniture on the recipe wall, and how often the game is read for it.</summary>
public class FurnitureTipsTests
{
    private readonly List<int> _reads = new();
    private string _words = "Size";

    [Fact]
    public void Only_furniture_recipes_get_lines()
    {
        var tips = Tips();

        tips.Use(Bench.Book().All.ToList());

        Assert.Equal("""{"crate":{"item":5,"lines":[["Size","Small"]]}}""", tips.Step("en"));
    }

    [Fact]
    public void Nothing_is_sent_or_read_again_while_the_recipes_stay_the_same()
    {
        var tips = Tips();

        tips.Use(Bench.Book().All.ToList());
        tips.Step("en");
        tips.Use(Bench.Book().All.ToList());

        Assert.Null(tips.Step("en"));
        Assert.Equal(3, _reads.Count);
    }

    [Fact]
    public void A_long_list_is_read_over_several_ticks_and_sent_once()
    {
        var tips = Tips();
        var many = Enumerable.Range(100, FurnitureTips.ReadsPerTick + 1).Select(id => Bench.CrateRecipe with { Key = "r" + id, ProductId = id }).ToList();

        tips.Use(many);

        Assert.Null(tips.Step("en"));
        Assert.Equal(FurnitureTips.ReadsPerTick, _reads.Count);
        Assert.Equal("{}", tips.Step("en"));
        Assert.Null(tips.Step("en"));
    }

    [Fact]
    public void Another_language_reads_and_sends_the_words_again()
    {
        var tips = Tips();

        tips.Use(Bench.Book().All.ToList());
        tips.Step("en");
        _words = "Taille";

        Assert.Contains("Taille", tips.Step("fr"));
    }

    [Fact]
    public void A_page_that_loaded_again_is_told_again()
    {
        var tips = Tips();

        tips.Use(Bench.Book().All.ToList());

        var first = tips.Step("en");

        tips.Forget();

        Assert.Equal(first, tips.Step("en"));
        Assert.Equal(3, _reads.Count);
    }

    [Fact]
    public void Turned_off_the_lines_leave_the_page()
    {
        var tips = Tips();

        tips.Use(Bench.Book().All.ToList());
        tips.Step("en");
        tips.Use(Array.Empty<Recipe>());

        Assert.Equal("{}", tips.Step("en"));
    }

    private FurnitureTips Tips() => new(id =>
    {
        _reads.Add(id);

        return id == Bench.Crate ? new[] { new TipLine(_words, "Small") } : Array.Empty<TipLine>();
    });
}
