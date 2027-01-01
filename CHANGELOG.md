# Changelog

## 0.14.1

- The workbench does a little less work each time it counts your materials from every home storage.

## 0.14.0

- Point at a furniture recipe to see what the furniture does once you place it: its size, what you can do with it and what that gives you, its power, and its storage. If you have Info Pack 0.10.1 or newer, its own tooltip shows this when you hold Shift. Turn it off with `FurnitureInfo` in the settings.
- Now needs Exiled's Toolkit 0.53.0 or newer.
- Now in Spanish too. This is a machine translation. For Spanish you need Exiled's Toolkit 0.53.1 or later.

## 0.13.0

- You can now make the icons on the workbench screen bigger or smaller. Drag the new slider next to the search box, from 75% to 200%. It changes the recipe icons and the materials in a recipe's details, and the size you pick is kept. You can also set it with the new `IconSize` setting.

## 0.12.1

- If the game drops a craft before it finishes, the workbench screen no longer stays stuck. Before, recipes and the Craft button did nothing until you closed the workbench, and the queue waited forever. Now the queue tries the craft once more, then stops and tells you if that fails too.

## 0.12.0

- Furniture upgrades: when you're short of materials, a new button on the upgrade screen queues the ones you can craft. Press it on as many upgrades as you like, then open a workbench and press Craft queue.
- Now needs Exiled's Toolkit 0.52.0 or newer.

## 0.11.3

- When a queued craft starts but doesn't finish, the queue now tells you after 30 seconds instead of waiting with no message. The workbench only crafts while game time is running, so a craft started while time is stopped finishes once it runs again.

## 0.11.2

- The new workbench screen is now the only one. The old recipe list and the `NewLayout` setting are gone.
- New Materials tab: what the whole queue uses, what is short, and everything you keep in stock.
- The furniture plan button is on the new screen.
- Category names show in full, and a category with no recipes has no button.
- Fixed: the queue jumped back to its first order each time something in it changed.
- Fixed: after dragging an item, the screen could stay at the wrong size.
- Fixed: the queue's heading was mistranslated in Korean, Japanese, Russian and French.

## 0.11.1

- The new workbench screen has a Recent group at the top with the last four recipes you made, newest first. It shows while the list isn't searched or filtered.

## 0.11.0

- New workbench screen. Every recipe is a small picture, grouped by category under a colored heading. Green means you can make it, amber means parts get made first, red means you're short, and grey means it's locked. Pick one to see what it needs, what you're still missing and how to get it, then craft it or add it to the queue. The workbench grid is one tab away, and the queue stays on screen with your stamina.
- With Storage Hub 0.18.0 or later installed, the new screen shows its bag column in place of the bag, lights the materials the picked recipe needs, and picking an item there shows only the recipes that use it.
- When the queue is short of a part you can't make yet, it now says what unlocks it: "Can't make Wall Heater ×1: short of Fine Sheet Metal ×1 (Unlocked at Crafting Level 3)". Before, it only said you were short of it, even with plenty of materials.

## 0.10.12

- Fixed: the search box on the workbench screen now accepts Chinese and other typing that needs an input method.
- Made for Survival Log 1.2.25264.

## 0.10.11

- Made for Survival Log 1.2.24806.
- The Korean, Japanese, Russian and French translations now come with this mod. Before, they came with Exiled's Toolkit. Get Exiled's Toolkit 0.47.0 or later with this version.

## 0.10.10

- Made for Survival Log 1.2.24510. Needs Exiled's Toolkit 0.38.0 or newer.
- In Chinese, a short material in the folded materials list no longer has a space between its name and the missing count.

## 0.10.9

- Made for Survival Log 1.2.24510. Needs Exiled's Toolkit 0.38.0 or newer.
- Cleaned up how the mod keeps its text, so it can be translated. Nothing you see changes.

## 0.10.8

- Made for Survival Log 1.2.24510. Needs Exiled's Toolkit 0.34.0 or newer.
- Cleaned up how the mod keeps its text, so it can be translated. Nothing you see changes.

## 0.10.7

- Animal recipes now go in an Animals group in the recipe list, as they do in the game's list.
- The game's furniture plan button now shows at the top of the recipe list. Before, the mod hid it.
- New Unlocked filter, like the one the game added to its recipe list. It hides recipes you have not unlocked yet.
- Made for Survival Log 1.2.24311.

## 0.10.6

- Turning on KeepStocked with a workbench open now shows your targets right away.
- Turning UseAllHomeStorages on or off now updates an open workbench right away.
- The workbench screen does a little less work while it is open.
- Made for Survival Log 1.1.21671.

## 0.10.5

- Clearer wording in the settings, on the workbench screen and in the queue's messages.
- Made for Survival Log 1.1.20719.

## 0.10.4

- Now needs Exiled's Toolkit 0.19.0 or newer, because it uses the Toolkit's shared code. Update the Toolkit first.
- Made for Survival Log 1.1.20719.

## 0.10.3

- **Warning:** needs Exiled's Toolkit 0.11.0 or newer. Update the Toolkit first.
- Removed a harmless warning the mod logged when the game started.
- Made for Survival Log 1.1.20151.

## 0.10.2

- Fixed: the first queued craft after you open a workbench showed an empty progress bar until it finished. It now fills like the rest.
- Made for Survival Log 1.1.20151.

## 0.10.1

- While the workbench is closed, the queue now tells you with a pop-up from Exiled's Toolkit when it finishes, stops or pauses. The pop-ups also go to the Notifications history.
- Exiled's Toolkit 0.11.0 or newer is now required.
- Made for Survival Log 1.1.19611.

## 0.10.0

- New: `UiScale` under Interface sets the size of Crafting Hub's windows, from 75% to 200%, separately from Exiled's Toolkit's UI size. At 0, the default, they follow the Toolkit's size. Needs Exiled's Toolkit 0.11.0 or newer.
- Made for Survival Log 1.1.19611.

## 0.9.11

- Fixed: a stutter the first time in a session that you open a workbench.
- Fixed: short stutters while a workbench works out which recipes you can make through intermediates, mostly when your storages hold a lot of items.
- Made for Survival Log 1.1.19611.

## 0.9.10

- The recipe list and the craft queue on the workbench can be drawn bigger or smaller with the UI size setting of Exiled's Toolkit 0.10.0 or newer. Changes show at once. They only grow as long as the whole workbench still fits in the game's window, so the game's panels keep their size.
- Their tooltips follow the same size and show next to the pointer.
- Fixed: when the game window was too small for the whole workbench and the game drew it smaller, Crafting Hub's tooltips showed away from the pointer.
- Made for Survival Log 1.1.19611.

## 0.9.9

- Fixed: small stutters while you play, mostly with the workbench closed.
- The workbench recipe list redraws only the cards whose counts or marks changed, so it stays quick with many recipes.
- Made for Survival Log 1.1.19611.

## 0.9.8

- Works with the workbench in game version 1.1.19611. Recipes in the queue, on cards and in messages show their names again instead of numbers.
- Fixed: materials in your home storages showed as missing on game version 1.1.19611.
- Made for Survival Log 1.1.19611.

## 0.9.7

- Colors: a card for something that can be dyed has a row of color dots under its materials, one for each color the game's dye bar offers, with how much of that dye you have.
- Pick a color, and Add, the bell and clicking the card's picture or name all use it. The striped dot is the plain version.
- Made for Survival Log 1.1.19131.

## 0.9.6

- Workbenches no longer take materials from the neighbor's basket, and what you put there for her no longer counts toward Keep stocked.
- Made for Survival Log 1.1.19131.

## 0.9.5

- Point at a card's picture or name, or at an order in the queue, for a tooltip of the item it makes (the full item tooltip with Info Pack 0.8.5 or newer).
- Made for Survival Log 1.1.19131.

## 0.9.4

- Fixed: the stamina meter, the queue's stamina need and the stamina cost on cards never showed.
- Point at a material on a card to see its name, and at the bell, the amount or its - and + to see what they do. With Info Pack 0.8.5 or newer installed, these use its tooltip, and a material gets the full item tooltip.
- Made for Survival Log 1.1.19131.

## 0.9.3

- The workbench screen has a new look in the gold style of the other hubs.
- Recipe cards sit two to a row. Each material is on its own line with how much you need and how much you have, and the stamina a craft takes sits beside Add.
- The bell on a card keeps that item in stock and shows the kept count. Kept items have their own tab beside the queue.
- The queue column shows how much stamina the queued orders take against what you have. Each order shows its own stamina cost. Intermediates made on the way are not counted in this figure.
- The materials list folds to a line of what is short. Click it to see the whole list.
- The up and down arrows on queue orders are gone. Drag an order by its handle to move it.
- Shorter filter names: Can make, Parts first, Kept.
- Made for Survival Log 1.1.19131.

## 0.9.2

- "Materials for the whole queue" no longer shows you short of materials a batch has already used. An order in the craft queue counts down by one as each craft finishes, and leaves the queue with its last craft.
- Crafts finished before you press Stop come off the order.
- Your stamina shows beside the craft queue again, each recipe shows what a craft costs, and a bar says so when the queue cannot go on for lack of stamina.
- After a game update, Mod Manager can tell you if this mod may need an update.
- Made for Survival Log 1.1.19131.

## 0.9.1

- The recipe list and queue are no longer squeezed while the bag is open. The bag panel beside them is now only as wide as the tab it shows, instead of as wide as your widest storage.

## 0.9.0

- Mod Manager's Mods screen shows the mod's name, description, category and links, and links to this changelog.
- The Mods screen lists Stacking as a mod it works with, and BetterCrafting as one it does not work with. While BetterCrafting is installed, Crafting Hub does not load.
- `AutoStart` stays hidden on the Mods screen while `KeepStocked` is off.
- Exiled's Toolkit 0.4.0 or newer is optional. With it, settings you change on the Mods screen take effect right away. Without it, they take effect the next time you start the game.

## 0.8.0

- Crafting is a lot smoother: pulling materials and finishing a craft no longer freeze the game for a moment each time.
- Intermediate parts a recipe needs go into the queue as their own orders, ahead of the item that needs them, so the "Made on the way" list is gone.
- Cards say "Can make now" whenever you own enough of every material. Before, with the Stacking mod, a material held in one stack bigger than the recipe needs made the card say "Cannot make now".
- When the queue stops because your stamina is too low, a bar over the queue says so.
- Keep on a recipe card starts at 1 instead of 10.

## 0.7.1

- First release.
- A wider workbench screen with a search box and a craft queue.
- Workbenches use every storage in your home.
- Intermediate materials are made for you.
- The queue crafts different recipes one after another.
