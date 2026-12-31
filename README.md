# Crafting Hub

Craft from your whole house, make intermediates on the way, queue different recipes, and keep items stocked.

A workbench in Survival Log only takes materials from the storages linked to it, makes one recipe at a time, and won't help when you have the raw materials but not the planks or parts in between. Crafting Hub lets every workbench use every storage in your home, marks recipes you could make once their intermediates are crafted, and crafts a queue of recipes for you, intermediates included. Tell it to keep 10 bandages and it tops them back up whenever you open a workbench.

## Features

- **Every home storage counts**: a workbench counts and takes materials from every storage in your home, not only the ones linked to it. That goes for the materials list, which recipes show as craftable, how many you can craft at once, and the materials put on the bench. The neighbor's basket is left out, so what you put in it for her stays there.
- **A new workbench screen**: every recipe is a picture on one wall, sorted by category under colored headings. Pick one and its details open on the right. The workbench grid is on a tab beside the details, and the queue runs along the bottom. The last four recipes you made are in a Recent group at the top. The furniture plan button is at the end of the filters.
- **Icon size**: drag the slider next to the search box to make the icons bigger or smaller, from 75% to 200%.
- **Search**: type part of a recipe's name, or of a material it uses. Typing doesn't move your character. Press Enter when you're done, or the x to empty the box.
- **Filters**: All, Can make, Favorites, Kept (when keep stocked is on) and Unlocked. Each one shows how many recipes it holds. The buttons above them show one category at a time.
- **Recipe pictures**: green means you can make it now, amber means some parts get made first, red means you're short, and grey means it's locked. The number is how many you have at home. An item you keep in stock shows that against its count, like 3/5, in yellow while it's under the count. A star marks a favorite.
- **Details**: what the picked recipe needs and how much you have, what you're still missing and how to get it, and which parts get made first. Picking a recipe also puts it on the workbench, except while the queue is running.
- **Colors**: if an item can be dyed, its details have a row of color dots, each with how much of that dye you have at home. Pick one and Craft, Add to queue and Keep in stock all use that color. The first dot is plain. The queue takes the dye like any other material.
- **Parts first**: a recipe you can't make yet, but could after crafting its parts (planks for a crate, say), is amber. Its details list the parts.
- **Craft**: set the amount with -, + or Max, then press Craft. It makes any parts first, then the recipe. If the queue is already crafting, this goes next. If the queue is paused, press Stop first.
- **Add to queue**: puts the amount you set at the end of the queue. Adding the same recipe as the last order adds to that order.
- **The queue**: each order shows how many crafts it has and where it stands: Ready, what gets made first, or what it's short of. Change its number with - and +, drag it by its handle to move it, or remove it with its x. Removing the order being crafted stops the run. Removing any other order leaves it running. The running order has a bar that follows the game's craft progress.
- **Materials**: this tab lists everything the queue uses, how much it needs and how much you have. A number on the tab tells you how many materials are short. Before you start, a warning names the first order that will come up short, because the queue stops there.
- **Craft queue**: crafts the queue in order, making intermediates as needed.
- **Stop**: shown while the queue runs or is paused. Nothing more is started, and the queue is kept.
- **Clear**: empties the queue (shown when the queue is not running).
- **Closing the workbench pauses the queue**: the game cancels a craft when its window closes, so the queue waits instead. Open any workbench and, after about a second, it carries on there where it left off. You walk to the workbench yourself. Crafts finished before you closed it are counted, so they are not made twice.
- **Keep in stock**: set how many of an item to keep at home with the - and + on its Keep in stock line in the details. The Materials tab lists everything you keep, with an x to stop keeping it.
- **Tooltips**: point at a recipe, an order or a material for its name, or at a button for what it does. A furniture recipe also shows the furniture's size, what you can do with it, its power and its storage. With [Info Pack](https://www.nexusmods.com/survivallog/mods/81) 0.10.0 or newer installed, items get the full item tooltip instead, and holding Shift shows the furniture lines there.
- **Topping up**: each time you open a workbench, it counts what your home holds of each kept item and queues the crafts that bring it back up to its count. With `AutoStart` on and nothing else in the queue, the queue starts by itself.
- **Furniture upgrades**: on the upgrade screen of furniture that mods add upgrades to, "Queue what's missing at the workbench" adds the materials you're short of to the queue, for as many upgrades as you like. They show up in the queue about a second and a half after you open a workbench, once it's free. What you have at home and what is already queued counts. Orders you don't have the materials for go last. Press Craft queue to make them. Upgrades waiting for a workbench are forgotten when you quit the game or load another save.
- **Stamina**: the queue shows your stamina and how much the orders take ("queue needs 18"), and the details show what one craft takes. The queue's number leaves out the parts made on the way, so the real cost can be higher.
- **Status line**: the top of the queue says what is crafting now, what was topped up, and why a run stopped.
- **Log file**: every step and every stop is written to `BepInEx\crafting-hub.log`.
- **Storage Hub's bag column**: with [Storage Hub](https://github.com/AnExiledDev/SurvivalLog-StorageHub) 0.18.0 or later installed, its bag column takes the bag's place on the left. The materials the picked recipe needs light up in it, and picking an item there shows only the recipes that use it. Without it, the game's bag stays there.

Every craft goes through the same clicks you would make on the workbench (pick the recipe, set the quantity, craft, close the result), so the game's usual checks, locks and timings still apply.

Crafting Hub adds no data of its own to your save. Keep-stocked counts are kept in a separate file (see [Keep stocked](#keep-stocked)). The crafts it runs are real crafts. They use up materials from any storage in your home and add the results, exactly as if you had clicked them yourself. You can remove it at any time. Workbenches go back to their linked storages, and nothing already crafted changes.

The panel and its messages follow the game's language: English, Chinese, Korean, Japanese, Russian, French or Spanish. Korean, Japanese, Russian, French and Spanish are machine translations and need Exiled's Toolkit 0.47.0 or later (0.53.1 for Spanish). The game has no French pack, so to get French, pick it in the Toolkit's `Language` setting. Recipe and item names are the ones the game uses.

## How it works

The intermediates for a recipe come only from recipes the workbench lists. Every workbench lists the same recipes (the game picks them by your level and what you have unlocked, not by which workbench it is), so any workbench can make every step. A recipe that is still locked is never marked and never used as an intermediate. `MaxDepth` limits how many layers of intermediates one recipe may need.

Before each step the run plans again from what your house holds right now, so materials you add or use while it runs are taken into account. Each batch is capped at the most the game allows with what is laid out.

Crafting only happens while the workbench window is open, because the game cancels a craft in progress when its window closes, before any materials are used. So when you close the workbench during a run, the queue pauses ("The workbench was closed. The queue carries on when you open any workbench."). Crafts the game finished before the close, a whole batch or part of one, count against their order. The craft that was cancelled is made again when the queue carries on.

A paused queue carries on at the next workbench you open, the same one or another, about a second after you open it, and plans again from what your house holds then. The mod never moves your character: you walk to a workbench and open it yourself. With `UseAllHomeStorages` off, another workbench plans from its own linked storages, so it can come up short where the first one did not. The run then stops and says what it is short of. Press Stop to end the pause. Nothing is topped up while a queue is paused. With `OtherBenches` off, the queue carries on only at the workbench it was running on. Opening a different one leaves it waiting ("The queue carries on at the workbench it was running on. To run it here, press Stop, then Craft queue."), and Stop, then Craft queue, runs it at the one you have open. With `ResumeOnReopen` off, closing the workbench stops the run instead, and Craft queue carries on.

If the workbench ever shows a batch in progress with nothing being made, the queue waits 3 seconds, says so on the status line, and carries on with the next craft. If the workbench shows a craft in progress with no change for 30 seconds, the status line says it is still waiting. The queue keeps waiting and does nothing else.

A run stops with a message in the status line when:

- the workbench window closes and `ResumeOnReopen` is off ("The workbench was closed, so the queue stopped. Press Craft queue to carry on.")
- a recipe is not in your recipe list yet or not unlocked yet
- your house is short of something ("Can't make ...: short of ..."). For a part you can't make yet, it also says what unlocks it, like "(Unlocked at Crafting Level 3)".
- you are out of stamina ("Out of stamina: Repair Parts needs 8 per craft, you have 3"). While you're out, the queue also says "Stamina too low to craft".
- the game locks the recipe (the game's lock reason is shown), or the workbench holds more than one craft's worth of materials
- the workbench is stuck after a craft and stays stuck (close it and open it again, and the queue carries on)
- the workbench cannot be read for 3 seconds, the game makes nothing from a craft twice in a row, or 20 errors happen in a row (details in `BepInEx\crafting-hub.log`)
- the game does not lay out the materials within 6 seconds, a craft does not start within 4 seconds, or the result screen does not close within 4 seconds
- 30 intermediate crafts have been made without finishing the recipe they were for

## Keep stocked

A kept item is topped up about a second and a half after you open a workbench, and again right after you change its count. It is never checked on a timer or after a run ends, so a craft that keeps failing does not start another round by itself. If the workbench is busy when the check comes due, that check is skipped. Close and open the workbench once it is free.

What your home holds is counted the same way the game counts what you can craft from: your own inventory plus every storage in your home, hidden ones too, but not the neighbor's basket. What is already in the queue counts as well, so opening the workbench twice does not queue the same crafts twice.

Crafts are only queued when the workbench is free (no craft running, no result showing, the queue not running) and the materials are in the house. Each order is capped at what the materials allow, after the orders already in the queue have taken theirs. If nothing can be made, the status line says which items are short and nothing is queued. Intermediates are made as for any other order, up to `MaxDepth`.

Topping up one item never uses what you keep of another. Keep 4 planks and 1 crate, and the crate's planks are made fresh instead of taken from the 4 you keep. Only what is above a kept count is used. Orders you queue yourself can still use anything in the house.

A recipe that makes several at once is crafted in whole crafts, so you can end up a little over the count (keep 5 planks with a recipe that makes 2, and you get 6).

Kept counts belong to the save you are playing. They are stored in `BepInEx\config\com.dev.survivallog.craftinghub.targets.txt`, one line per item, next to the name of the game's save file. Other saves' lines are never touched. If the file is there but cannot be read (another program holds it open, for example), no count can be changed until it can be read again, so the save's other counts are never written over. The status line says so and the log has the reason.

## Known issues and limits

- The queue only crafts at the workbench whose window is open, because the game uses your character for that. The mod never moves your character. When the queue pauses, you walk to a workbench and open it yourself. Anything made somewhere other than a workbench is not made for you. The run stops and says what it is short of.
- The queue lives in memory only. Quitting the game or loading another save empties it.
- When the queue carries on after you open a workbench, it starts crafting right away. Press Stop first if you opened the workbench to do something else.
- A craft that is still going when you press Stop is not counted against its order, so starting the queue again can make that batch a second time. Check the queue before you press Craft queue again.
- If you close the workbench in the same moment a single craft finishes, that craft can be made once more when the queue carries on, using the materials for one more craft.
- A failed craft still counts against its order, because the game spent the materials. It is not retried, and the next step is planned from what the house holds.
- With `UseAllHomeStorages` on, a storage you set the game to leave out of crafting is still left out, but every other storage in your home is used, including ones you may have meant to keep for something else.
- A kept item is only topped up with the recipe you set the count on.
- Spoiled food counts toward a kept count, because the game counts it, but the game does not craft with it.
- Keep-stocked counts are tied to the save file's name. When the game starts a new file from an old one (rolling back or restarting from a snapshot), the new file starts with no kept counts.
- The queue does not show how long a craft takes. The running order's bar follows the game's progress bar instead.
- BetterCrafting also changes the workbench's storage list. Do not use both (see [Requirements](#requirements)).

## Requirements

- Survival Log 1.3.25706 or 1.3.26018. It's built for these versions, and a game update can break it until the mod is updated.
- The [BepInEx Pack for Survival Log](https://www.nexusmods.com/survivallog/mods/12), the BepInEx 6 (IL2CPP) build for the game.
- Optional: [Mod Manager](https://www.nexusmods.com/survivallog/mods/73). With it, you can change every setting in game on its Mods screen and see what each one does, without opening the config file.
- Not together with BetterCrafting. Both change which storages a workbench uses, so remove BetterCrafting before installing this. While BetterCrafting is installed, BepInEx does not load Crafting Hub, and the Mod Manager lists BetterCrafting under DOES NOT WORK WITH.
- [Exiled's Toolkit](https://github.com/AnExiledDev/SurvivalLog-ExiledToolkit) 0.53.0 or newer. Crafting Hub does not load without it. The Toolkit shows the queue's messages as pop-ups while the workbench is closed, applies settings changed on the Mod Manager's Mods screen without a restart, and its UI size setting draws the workbench screen bigger or smaller. Crafting Hub's own `UiScale` under Interface sets a size for this mod alone. At 0, the default, it follows the Toolkit's size.
- Optional: [Info Pack](https://www.nexusmods.com/survivallog/mods/81) 0.10.0 or newer. With it, recipes, queued orders and materials show the full item tooltip. Without it, Crafting Hub shows the item's name, and what furniture does, in a tooltip of its own.

## Install

1. Install the [BepInEx Pack for Survival Log](https://www.nexusmods.com/survivallog/mods/12) (if no other mods were installed before, start the game once so BepInEx finishes setup, then quit).
2. Install Exiled's Toolkit. Download `ExiledToolkit-x.y.z.zip` from [its latest release](https://github.com/AnExiledDev/SurvivalLog-ExiledToolkit/releases/latest) or from [Nexus Mods](https://www.nexusmods.com/survivallog/mods/61), and extract it into the game folder (the folder with `SurvivalLog.exe`).
3. Download `CraftingHub-x.y.z.zip` from the [latest release](https://github.com/AnExiledDev/SurvivalLog-CraftingHub/releases/latest) or from [Nexus Mods](https://www.nexusmods.com/survivallog/mods/76).
4. Extract the zip into the game folder (the folder with `SurvivalLog.exe`). It holds a `BepInEx` folder, so the DLL lands in the right place. When asked, merge the folders. The result should be:
   `C:\Program Files (x86)\Steam\steamapps\common\Survival Log\BepInEx\plugins\CraftingHub.dll`
5. If you use BetterCrafting, delete its DLL from `BepInEx\plugins`.

## Uninstall

Delete `CraftingHub.dll` from the `BepInEx\plugins` folder. For a clean slate, also delete `BepInEx\config\com.dev.survivallog.craftinghub.cfg`, `BepInEx\config\com.dev.survivallog.craftinghub.targets.txt`, `BepInEx\crafting-hub.log` and `BepInEx\crafting-hub.log.1`.

## Configuration

Settings live in `BepInEx\config\com.dev.survivallog.craftinghub.cfg`, created the first time the game starts with the mod. Change them in game on the Mod Manager's Mods screen, where they take effect at once, or edit the file while the game is closed. Each setting in the cfg file is explained in English and Simplified Chinese. See [CONFIG.md](CONFIG.md) for every setting.

## Troubleshooting

Built against BepInEx `6.0.0-be.788`.

Check `BepInEx\LogOutput.log` for `===== Crafting Hub x.y.z started` (x.y.z is the mod's version), followed by `workbenches use every home storage` and `intermediates up to 4 deep, marks on, keep stocked on, auto start on, resume on reopen on, other workbenches on`. The words change with your settings, and a setting changed on the Mods screen writes them again. The same lines, plus every step of every run and why it stopped, are in `BepInEx\crafting-hub.log`, which survives restarts. When that file reaches 1 MB, it is moved to `crafting-hub.log.1` and a new one is started.

If the workbench looks like the unmodded one, check that BetterCrafting is not in `BepInEx\plugins`. BepInEx skips Crafting Hub while it is there, and `LogOutput.log` says so.

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

## Feedback and bug reports

Found a bug, have an idea, or something feels off? Come say hi in the [unofficial modding Discord for Survival Log](https://discord.gg/pDrQtqbZgb). You can also post in the Posts tab of the mod's Nexus Mods page. When reporting a bug, attach `BepInEx\LogOutput.log`, `BepInEx\crafting-hub.log` and `BepInEx\crafting-hub.log.1`.

To reach me directly, message `exiled.dev` on Discord. You can find me in the [unofficial modding Discord](https://discord.gg/pDrQtqbZgb) and the [official Survival Log Discord](https://discord.gg/MZGg4gQAUe). I'm also on X as [@AnExiledDev](https://x.com/AnExiledDev).

A Survival Log wiki with detailed documentation for all of my mods is coming soon.

## Build

This is a BepInEx 6 IL2CPP plugin. It compiles against BepInEx and the game's IL2CPP interop assemblies, so you need a game install with BepInEx set up and started once. Those assemblies come from the game and are not part of this repo. You also need the .NET 8 SDK.

```
dotnet build src/CraftingHub -c Release -p:GameDir="C:\path\to\Survival Log"
```

`GameDir` is the game folder. The default in the project file is a local path you will almost certainly need to override. The output DLL is at `src\CraftingHub\bin\Release\CraftingHub.dll`.

The unit tests cover the pure rules (planning intermediates, chain marks, the queue and the run, costing the whole queue, topping up kept items) and the workbench screen's script, run against a stand-in workbench page. They need nothing from the game:

```
dotnet test tests/CraftingHub.Tests
```

## License

MIT. Copyright (c) 2026 AnExiledDev. See [LICENSE](LICENSE).
