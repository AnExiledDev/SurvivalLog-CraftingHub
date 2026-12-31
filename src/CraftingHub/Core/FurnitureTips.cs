using System;
using System.Collections.Generic;
using System.Text;

namespace CraftingHub.Core;

/// <summary>One line about a piece of furniture, like "Power use" and "30".</summary>
public readonly record struct TipLine(string Label, string Value);

/// <summary>
/// What the furniture on the recipe wall does once it is placed, for the page's tooltips. Reading one piece means many
/// small reads from the game, so a few are read per tick and the page is told once all of them are known. A piece is
/// read once per language.
/// </summary>
public sealed class FurnitureTips
{
    /// <summary>How many items one tick reads.</summary>
    public const int ReadsPerTick = 8;

    private readonly Func<int, IReadOnlyList<TipLine>> _read;
    private readonly Dictionary<int, IReadOnlyList<TipLine>> _lines = new();
    private IReadOnlyList<Recipe> _recipes = Array.Empty<Recipe>();
    private string _language = "";
    private string? _sent;
    private bool _isDone = true;

    /// <param name="read">The lines of an item's furniture; none when the item is not furniture.</param>
    public FurnitureTips(Func<int, IReadOnlyList<TipLine>> read) => _read = read;

    /// <summary>The recipes on the wall now. An empty list takes the lines off the page.</summary>
    public void Use(IReadOnlyList<Recipe> recipes)
    {
        _recipes = recipes;
        _isDone = false;
    }

    /// <summary>The page lost what it was told, so the next step sends it again.</summary>
    public void Forget()
    {
        _sent = null;
        _isDone = false;
    }

    /// <summary>Reads a few more pieces. Gives what to tell the page once everything is read and it differs from what the page has.</summary>
    public string? Step(string language)
    {
        if (language != _language)
        {
            _language = language;
            _lines.Clear();
            _isDone = false;
        }

        if (_isDone || !ReadSome()) return null;

        _isDone = true;

        var json = Json();

        if (json == _sent) return null;

        return _sent = json;
    }

    private bool ReadSome()
    {
        var left = ReadsPerTick;

        foreach (var recipe in _recipes)
        {
            if (_lines.ContainsKey(recipe.ProductId)) continue;
            if (left-- == 0) return false;

            _lines[recipe.ProductId] = _read(recipe.ProductId);
        }

        return true;
    }

    /// <summary>By recipe key: the item's id, which Info Pack finds it by, and its lines. A dyed look shares its plain recipe's tile.</summary>
    private string Json()
    {
        var json = new StringBuilder("{");
        var isFirst = true;

        foreach (var recipe in _recipes)
        {
            var lines = _lines[recipe.ProductId];

            if (lines.Count == 0 || recipe.BaseKey != null) continue;

            HubView.Comma(json, ref isFirst);
            HubView.Str(json, recipe.Key).Append(":{\"item\":");
            HubView.Num(json, recipe.ProductId).Append(",\"lines\":[");

            var isFirstLine = true;

            foreach (var line in lines)
            {
                HubView.Comma(json, ref isFirstLine);
                json.Append('[');
                HubView.Str(json, line.Label).Append(',');
                HubView.Str(json, line.Value).Append(']');
            }

            json.Append("]}");
        }

        return json.Append('}').ToString();
    }
}
