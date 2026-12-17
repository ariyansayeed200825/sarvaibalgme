# Island Survival: 100 Days — Parts 1–31

A 3D open-world survival game that runs in the browser. It uses a custom WebGL 2 engine, so you don't need to install, build or download anything.

## How to run
1. Open **`index.html`** in an up-to-date **Chrome, Edge or Firefox** on a desktop computer. Hardware acceleration must be on.
2. Click **CLICK TO BEGIN**. Browsers only allow sound after a click, so music and sound start here.

It works straight from the file system and offline. You can also serve the folder with any static server, for example `npx serve .`.

## Game flow
Startup (animated island backdrop) → Intro (Parts 27/28: logo, in-engine camera shots of the island and your survivor, subtitles; skip with any key, SKIP or a tap) → Loading screen → Main Lobby → Character Selection → Island Selection → Save-slot pick → Game Spawn (on the beach) → Survival gameplay. Online (Parts 29–31, needs the game server): Lobby → ACCOUNT (register / sign in) → MATCH (matchmaking) → match world.

The loading bars show real work. Each step is an actual task: compiling shaders, rendering 6 island previews and every item icon from its 3D model, building the survivor models, warming the world-model cache and starting the audio engine. The island spawn bar tracks the steps of terrain, vegetation and resource generation.

## Controls (rebindable in Settings → Controls)
| Action | Key |
|---|---|
| Move | W A S D |
| Sprint | Shift |
| Jump | Space |
| Crouch | C (or Ctrl) |
| Interact / gather (hold) | E |
| Secondary action (fill bottles, add wood, drink) | Q |
| Unequip tool | H |
| Journal | J |
| Marketplace (Parts 23/24) | . (Period) |
| Expedition journal (Parts 25/26) | , (Comma) |
| Swim up / dive (Parts 25/26) | Space / C or Ctrl |
| Inventory & crafting | Tab |
| Build menu | B |
| Rotate building piece | R or mouse wheel |
| Place / cancel piece | Left click / Right click or Esc |
| Hotbar (select / equip tool) | 1–6 |
| Use selected item | F |
| Camera | Mouse. Click the game to lock the cursor, or hold the right button. Wheel zooms. |
| Pause menu | Esc |
| Social & multiplayer window | O |
| Chat (in a shared world) | Enter or T · Esc closes |
| Accept / decline an invite or trade card | Y / N |
| Clan territory & wars (when no invite card is showing) | Y |
| Pick a dialogue choice | 1–9 |
| Island map | M |
| Vehicle: enter / exit | E (near a restored vehicle) |
| Vehicle: accelerate / brake & reverse / steer | W / S / A D |
| Vehicle: handbrake | Space |
| Vehicle menu (repair, storage, refuel) | Q (near a vehicle) |
| Attack / hunt with the equipped tool | Left click |
| Observe an animal (keep it centred) | Hold V |

## Features
- **Lobby (3D):** beach camp with your survivor, a rusted jeep, a campfire with sparks and light, palms swaying in the wind, distant mountains, animated ocean and drifting clouds. Every button opens its own working panel:
  - **Play:** Continue, New Game or Load.
  - **Character:** opens the survivor editor.
  - **Inventory:** your stash, plus the backpack from your last save, with "send stash to save".
  - **Shop:** outfits, accessories and supply packs, plus a trader that sells treasure from your save.
  - **Settings**
  - **Friends:** local list and a friend code.
  - **Clan:** create a clan, add friends to it, or leave it.
  - **Daily Rewards:** 7-day streak calendar.
  - **Missions:** track your real stats and pay coins, gems and XP.
  - **Profile:** rename, level and XP, lifetime stats.
  - **Multiplayer:** room code, plus a real WebSocket connection test.
- **Characters:** 4 survivors, each with a perk, 3 outfits and 6 accessories. Shop items stay locked until bought. You can rotate the preview by dragging and zoom with the wheel or slider, name your survivor, and preview the Idle, Walk, Run, Jump and Wave animations under Day, Sunset, Campfire and Studio lighting. Your selection is saved and carried into the game.
- **Islands:** Desert (open from the start), plus Jungle, Mountain, Forgotten, Snow and Dangerous. Each one has a preview rendered live, an environment description, a difficulty rating, resources and unlock requirements with progress bars. They unlock from real progress: days survived, structures built and map pieces found. Every unlocked island generates and is playable.
- **Desert Island:**
  - Terrain: dunes and hills, beaches, wet sand and a lagoon with depth-shaded water and foam.
  - Things to gather: palms, rocks, boulders, agave plants (fiber), berry bushes, branches, coconuts, crabs, shells and washed-up bottles.
  - Abandoned objects: a jeep, crates, barrels and a boat wreck.
  - **Sandstone temple ruins**, and three **hidden locations** (Sunken Temple Ruins, Smuggler's Cove, Lookout Peak) that hold loot chests.
  - Sound: wind, waves that get louder near the shore, birds by day, crickets by night, and campfire crackle.
- **Survival:** health, stamina, hunger and thirst. Raw crab hurts you, and seawater has to be boiled at a campfire. If you die you can respawn or load a save.
- **Inventory:** 24 slots (1–6 are the hotbar). Items stack, show icons rendered from their 3D models and have descriptions. You can drag and drop, right-click to split, use, discard, and move items to and from 20-slot storage boxes.
- **Crafting:** Stone Axe, Pickaxe, Torch, Rope and Bandage. At a lit campfire you can also cook crab and boil water. Crafting is timed and queued.
- **Building:**
  - Pieces: Wooden Floor, Wall, Door (opens and closes), Thatch Roof, Storage Box, Campfire (uses fuel) and Small Wooden Shelter (sleep through the night).
  - Placement: a live green or red preview snaps floors to a 4 m grid, walls and doors to floor edges, and roofs onto floors that have at least 2 walls.
  - Rules: you can rotate pieces; placement is checked for slope, water, obstacles, reach and materials. Pieces cost resources and show construction progress.
  - Finished structures have collision, and you can walk onto the floors.
- **Day/night:** the sun and moon move across a dynamic sky with stars. Sunrise and sunset colours, lighting, shadows, fog and ambience all change over the day. The day counter runs toward 100.
- **Save system:** 3 slots, autosave every 2 minutes and at each new day, plus Save, Load, Continue and New Game. Each save stores:
  - your character and position;
  - inventory and storage contents;
  - resource quantities, depletion and respawn;
  - buildings, door states and campfire fuel;
  - day, time and discovered locations.

  Your profile, progression and settings are saved separately and kept between sessions.

## Part 2: survival gameplay
- **Item database** (`js/data/gamedata.js`): one central `ITEMS` table. Every item has an id, name, 3D-rendered icon, description, category, stack limit, type and properties. Inventory, hotbar, storage, crafting, building, loot, pickups, the shop and save files all reference it.
- **Categories:** Resources, Tools, Food & Drink, Materials, Equipment, Building and Misc. Each has a filter tab in the inventory.
- **Gathering:**
  - Sources: trees, rocks, scrap piles and wrecks, agave (fiber), berry bushes, branches, coconuts, crabs, shells, bottles, crates and chests.
  - Every object has a limited quantity. It shakes and throws chips when hit, and trees fall when they run out.
  - Renewable resources regrow on in-game timers (berries 18 h … rocks 72 h), and regrowth is saved. Wrecks, crates, chests and bottles are gone for good once used.
- **Interaction system** (`InteractionManager.js`): any system can register as a provider. The prompt shows the object's name, its state and each action with its key: E for the main action, Q for the secondary. Some actions are tap, others are hold-to-repeat, and each plays an animation and shows the result.
  - Current providers: resources, dropped items, doors, storage, workbench, campfire (cook / add wood), rain collector (fill / drink), shelter (sleep), the spring (drink / fill bottles) and the sea shore.
- **Tools and equipment:**
  - Tools: Stone Hammer (building), Stone Axe, Stone Pickaxe, Stone Knife (extra plant yield) and Torch (light that burns down).
  - Each tool has its own durability, shown on its slot and in the HUD. Durability drops with every use, and the tool breaks at zero.
  - Equip or unequip with the hotbar keys (1–6, press again to unequip), H, a double-click or by dragging to the Hand slot. The best tool is equipped automatically when you start gathering.
  - The Fiber Backpack goes in the Back slot and adds 6 inventory slots.
- **Crafting** (`RECIPES`):
  - The window shows the recipe list and a detail pane: each requirement with what you have against what you need (red when short), the required station and any lock.
  - You can craft ×1 or ×5. Crafting is timed and queued. Materials are taken when you start, and nothing crafts without them.
  - Stations: hand, Workbench, Campfire.
- **Progression** (`ProgressionManager.js`): milestones unlock from real play only.
  - Gatherer → Workbench. Carpenter → floors, walls and roofs. Fire Keeper → shelter. Water Finder → rain collector.
  - Craftsman → storage, nails, doors and the pickaxe. Handyman → backpack. Explorer → hidden locations shown on the compass.
  - A 4-chapter objective tracker appears on the HUD; the full Journal opens with **J**.
- **Survival:**
  - Hunger lasts about 2.2 in-game days and water about 1.5. Warnings appear at 50, 25 and 12.
  - Status effects: Well Fed (regenerates health, +25% stamina), Hungry and Thirsty (slower stamina regeneration), Exhausted and Injured. You lose health only when a meter is at zero.
  - Food items carry their own effects; raw crab hurts, cooked crab heals.
- **Water:**
  - Sources: the **Fresh Water Spring** (drink, or fill your empty bottles), the sea (seawater, boil it at a campfire), the **Rain Collector** (fills 1 bottle every 2 in-game hours, holds 4) and washed-up bottles.
  - Water is stored in bottles.
- **Storage:** 20-slot boxes with drag & drop, stacking, Deposit Matching, Deposit All (keeps your hotbar), Take All and a capacity counter. Contents are saved.
- **World pickups:** you can drop items (Drop 1 / Drop All / drag to the drop zone) and they appear on the ground. Picking up respects inventory capacity. When you're full, the item stays where it is and a message tells you, so nothing is deleted silently.
- **Survival HUD:**
  - Labelled bars with numbers, and a ghost bar that shows recent loss.
  - +/- popups when you eat or drink, and status-effect chips.
  - Day, time and a compass with markers.
  - An equipped-tool card with durability, plus durability bars on the hotbar.
- **Saving** (save version 2) stores: inventory, quantities, tool durability, equipped tool, backpack, hunger, thirst, health and stamina, storage contents, resource states and regrowth timers, dropped items, structures (including collector water and campfire fuel), the crafting queue, progression, objectives, discoveries and player position. Saves from Part 1 still load.

### Engine limitation
- The engine has no flowing-water simulation, so there are no running **streams**. The spring pool, the rain collector, the sea shore and bottles cover water collection instead.

## Part 3: modular building system
- **Build Mode** (press **B**):
  - Opens a construction dock with 8 category tabs (Foundation, Floors, Walls, Doors, Windows, Roofs, Structures, Furniture) and a Manage tab.
  - Each piece card shows its 3D thumbnail, name and cost, shown as *need / have* in green or red. Locked pieces show what unlocks them.
  - Picking a piece collapses the dock to a slim bar so the view stays clear. **B** toggles the catalogue, **Esc** or *Exit Build Mode* returns to normal play, and the hotbar and interactions come back.
- **35 pieces:**
  - Foundations: Small, Medium, Large.
  - Floors: Wooden, Reinforced.
  - Walls: Wooden, Reinforced, Half Wall.
  - Doors: Door Frame, Wooden Door, Double Door.
  - Windows: Window Frame, Small, Large.
  - Roofs: Flat, Sloped, Corner.
  - Structures: Pillar, Stairs, Ramp, Balcony, Fence, Gate, Lean-To, Rain Collector.
  - Furniture: Bed, Chair, Table, Shelf (10 slots), Storage Box, Workbench, Campfire, Torch Stand, Rug, Potted Plant.
- **Snapping on a 4 m grid:**
  - Foundations and floors snap onto their neighbours' grid.
  - Walls, doors, windows and fences snap to any cell edge, interior edges included, so you can make rooms.
  - Pillars snap to corners. Roofs and upper floors snap onto cells with at least 2 walls or pillars. Flat roofs and upper floors are platforms, so you can build further storeys on them.
  - Stairs go into a cell. Ramps and balconies go on outer edges. Fences can also chain freely from the end of another fence.
  - Furniture snaps to a 0.5 m grid aligned with the floor it stands on. **G** toggles grid snapping.
- **Preview and validation:**
  - Live green or red ghost that follows the camera aim and shows the reason when placement is invalid.
  - Checks: distance (≤ 10 m), collisions (height-aware), terrain slope, water, overlaps, support (nothing floats), occupied slots and materials.
  - Controls: R / Shift+R / wheel rotate, left-click places, right-click cancels. On-screen buttons do the same.
- **Cost:** materials are taken only when placement succeeds. New materials: Stone Bricks and Metal Plates (workbench).
- **Structures** have an ID, type, level, durability, status, construction progress and support links. They wear a little every day: level 1 loses 3% per day, level 2 1.5% and level 3 0.5%.
- **Manage** (aim at a structure in Build Mode):
  - **U Upgrade:** Basic Wood → Reinforced Wood → Advanced Construction. Durability goes up and the look changes.
  - **F Repair:** cost scales with damage.
  - **M Move:** furniture only.
  - **X Remove:** press twice to confirm. Returns 50% of the materials, or 100% within 30 s of placing.
  - **Protected:** pieces that hold up others, and storage that still holds items, can't be removed.
- **Furniture interactions:**
  - Bed: sleep, or set it as your respawn point.
  - Chair: sit to regain stamina quickly.
  - Shelf and Storage Box: open the storage UI.
  - Workbench: opens crafting. Campfire: opens cooking.
  - Doors and gates open and close. Torch stands light up at night.
- **Saving:** stores building IDs, types, positions, rotations, levels, durability, support links, door and fire states, storage contents, your bed spawn point and the grid setting. Every piece is rebuilt with its physics after loading.
- **Touch:** the dock buttons (rotate, build, cancel, grid, exit) work with mouse or touch. The game itself is designed for desktop and has no on-screen joystick or camera controls.

## Part 4: multiplayer, friends, clans, NPCs and quests

### Playing online (needs Node.js 18 or newer)
Online features use a small game server included in `server/`. It has **no dependencies**: no `npm install` is needed.
```
node server/server.js            # port 8787
node server/server.js --port 9000
```
Then open **http://localhost:8787** in the browser. The page is served by the same server and connects automatically. Each player opens the host's address (for example `http://192.168.1.20:8787` on a LAN). To play over the internet the host must forward the port or run the server on a public machine.

You can also open `index.html` from disk and connect manually: **Multiplayer → CONNECT** (default `ws://localhost:8787/ws`).

**If no server is running, every online screen says *unavailable / offline*. No fake players or results are shown.** NPCs, quests and single-player worlds work without a server.

Server data (accounts, friends, clans, shared worlds, reports) is stored in `server/data/db.json`. Each browser gets a player ID plus a secret token, kept in localStorage. The server stores only a hash of the token.

### What works online
- **Lobby & rooms:** online indicator; create public or private rooms (name, max players, island, co-op or clan-base mode); room list; join by 5-letter code; invite friends; ready check; host can start or kick; leave. The room panel shows name, host, players/max, island, mode, visibility, status, and each player's connection state.
- **Profiles:** unique player ID, avatar colour, character, level, survival stats, clan, online / last-seen. You can view other players' profiles. Privacy settings: who sees stats, who may join your world, who may send private messages.
- **Friends:** search by name or ID; send, accept, decline, cancel, remove; block and unblock. Tabs are Friends, Requests, Sent and Blocked. Duplicate requests are rejected by the server. **Join world** puts you into a friend's room.
- **Clans:** create a clan (name, tag, colour, logo, description). Clans have levels (XP from donations). Roles are Leader, Officer and Member, with permissions enforced by the server: promote, demote, transfer leadership, kick. Join requests and invitations, clan settings, clan chat, shared clan storage (donate / take, with contributions tracked per member) and a clan base (a shared world whose building and storage rules the leader sets).
- **Teams:** up to 6 online friends, with a team chat channel.
- **Shared worlds:** a room's world belongs to its owner (a player or a clan). Structures, storage boxes and harvested resource nodes are stored on the server and persist between sessions. Building, removing, upgrading, repairing, moving furniture, doors, fuel and storage are applied **only after the server confirms them**. Visitors can't build or use storage until the owner grants it (World tab, or **ALLOW BUILDING** on a profile).
- **Players in the world:** interpolated characters with name tags and chat bubbles. Walk up to a player for **E** View profile or **Q** Offer a trade. Trades are escrowed: your items are held until the other player accepts, and come back if they decline or don't answer within 2 minutes.
- **Chat:** Local (40 m in a world), Team, Clan and Private channels, with timestamps, unread badge and PM notifications. Click a name to whisper, mute, block or report. The server filters profanity, rate-limits messages, and blocks repeats.
- **Connection handling:** 6 s connect timeout; automatic reconnect with backoff; session resume (your room and world slot are kept for 60 s). Other players see you as "reconnecting…" meanwhile. Building and storage pause while you are offline. The server corrects impossible movement speeds.

### NPCs (work offline)
The **Survivors' Camp** near the spawn beach has 7 NPCs, each with a distinct personality and dialogue:

| NPC | Role | Offers |
|---|---|---|
| Old Tom | Survivor | Lore, quests, bandages (Friendly) |
| Mira | Trader | Buy and sell shop |
| Jonas | Explorer | Exploration quests, reveals places on your compass (Friendly) |
| Ada | Builder | Building quests, repairs your base (Trusted) |
| Lena | Farmer | Food quests, daily food basket (Friendly) |
| Rusty | Mechanic | Tool shop, tool repair for coins |
| Koa | Guide | Tutorial quests, "what next?" hints |

- **Behaviour:** NPCs follow the clock. In the morning they look around; during the day they work and wander; in the evening they sit by the camp fire; at night they sleep. They wave and greet you, and react to your health, hunger, thirst and the time of day.
- **Dialogue:** a window with portrait, friendship bar, numbered choices and a conversation history. Lines change with your progress (workbench built, spring found, places explored, days survived), quests, friendship level and earlier talks.
- **Friendship:** Stranger → Acquaintance (10) → Friendly (30) → Trusted (60). It grows from daily chats, small talk, visiting the camp, daily gift requests and quests. Higher levels unlock quests, services and trade discounts (3–15%).
- **Trading:** the buy/sell window has stock, quantities, prices and confirmation. It uses your real coins and backpack, and stock refreshes daily.

### Quests (work offline)
There are 17 quests in these categories: Gathering, Building, Exploration, Island Discovery, Resource Collection, NPC Assistance and Community. Each quest moves through Available → Active → Completed → Claimed. Objectives are real gameplay stats counted from when you accept the quest: items handed in to the NPC, places discovered, or NPCs talked to. Some quests need a friendship level or an earlier quest first.

The Journal (**J**) has a **Quests** tab where you can track, abandon (unless the quest forbids it) and claim. The tracked quest is shown on the HUD. Rewards go into your real backpack, coins, XP and NPC friendship. NPC and quest state is saved in your world save.

## Part 5: vehicles, exploration, map and island travel

### Vehicles
Every island has abandoned vehicles. Each one has its own model, location, condition, parts and storage:

| Vehicle | Where | Notes |
|---|---|---|
| Old Jeep | Desert Island, near the spawn beach | Unlocked; needs body work, a battery and 2 tires |
| Abandoned Sedan | Desert Island, at the Abandoned Beach Camp | Locked: the keys are in the camp's crate |
| Off-road Buggy | Jungle and Snow islands, at the supply location | Needs an engine rebuild |
| Supply Truck | Mountain and Dangerous islands, at the supply location | Locked (Mountain: keys in the Iron Mine); 30-slot storage |
| Old Jeep | Forgotten Island, at the camp | |
| Motor Boat | Every island, at the dock | Needs hull repair, an engine rebuild and a battery |

- **Walking up to a vehicle** shows its name and state (LOCKED / DAMAGED / NO FUEL / USABLE), condition, engine, fuel, restoration %, the missing parts and storage use. Each vehicle is marked on the map the first time you get close.
- **Restoration** (vehicle menu, **Q**) needs real items, used up only when the repair succeeds:
  - unlock with the key
  - repair the body or hull (scrap + nails, or planks for boats; needs a Stone Hammer)
  - rebuild the engine (Engine Parts — first finish Rusty's quest *Wheels in the Sand* to learn engine repair) or service it
  - install a battery and fit tires
  - refuel with Fuel Cans

  A vehicle can only be driven when every requirement is met. Notifications announce each step and the moment it is restored.
- **Where parts come from:**
  - crates at caves, camps, supply locations and secret areas
  - blueprints found while exploring: battery, tire, bio-fuel and engine parts
  - Rusty's and Vex's shops
- **Driving:**
  - **Controls:** W accelerate, S brake/reverse, A/D steer, Space handbrake, E exit.
  - **Terrain:** vehicles follow the ground (pitch and roll) and can't climb very steep slopes.
  - **Water:** land vehicles stop at deep water. Boats stay in water and run aground in shallows.
  - **Crashes:** collisions with trees, rocks, buildings and other vehicles damage the body and engine.
  - **Fuel and battery:** fuel burns with throttle, and the battery recharges while the engine runs.
  - **Camera, sound and HUD:** a chase camera, a synthesised engine sound, and a HUD with speed, gear, fuel, condition, engine and battery.
- **Storage:** each vehicle has its own inventory (6–30 slots). It uses the normal inventory screen with drag & drop, stacking and capacity limits, and it is saved.

### Exploration & map
- **New places on every island:** a transport dock, an abandoned camp, a cave, a hidden resource grove, a named beach, a secret area (only found up close), a supply location and a landmark (radio tower or lighthouse). Each island has its own names and loot.
- **One-time discovery rewards** (stored per island, never paid twice): coins, XP, items, crafting blueprints, a **sea chart** (from each island's landmark), a **new NPC** who then joins that island's camp, or a hint that marks another place on the map. A discovery card shows the rewards and your exploration progress.
- **The island map (M)** is drawn from the real terrain and covered by fog of war that clears as you explore. It shows:
  - your position, plus discovered places (or places revealed by hints)
  - found vehicles
  - camp NPCs, once the camp is found
  - quest markers for your tracked quest
  - your base, or the clan base in a shared clan world
  - other players in a shared world
  - your GPS waypoint and custom markers

  Click the map or a marker to set a GPS waypoint; the HUD then shows an arrow, the distance and the direction. **ADD MARKER** lets you place named markers (30 per island). You can also turn marker types on and off, and see each island's status.

### Islands & boat travel
- **Six islands**, each with its own:
  - terrain and look
  - survival conditions (for example, Snow Island: hunger ×1.5; Dangerous Island: thirst ×1.4)
  - island resource: wild herbs, iron ore, ancient relics, ice or sulfur
  - exploration places and loot
  - NPCs: Tala, Bjorn, Echo, Nanuq and Vex, alongside camp regulars
  - quests
- **Unlocking:** each island's landmark holds the sea chart for the next island (Desert → Jungle → Mountain → Forgotten → Snow → Dangerous). The Part 1 rules (days survived, structures, map pieces) still unlock islands too. A charted island also becomes available as a starting island in the lobby.
- **Travel:** use the sign at the dock (**E**). The travel screen lists each destination's environment, survival conditions, fuel cost and hours at sea, and checks the requirements:
  - you are at the dock
  - your restored boat is moored there
  - you have the chart
  - the boat has enough fuel
  - it is daylight
  - you are in a single-player world

  The crossing shows progress (you can turn back before 60 %), burns fuel and passes time. You arrive at the destination's dock, and your boat travels with you.
- **Saving:** the island you leave is kept in the save (structures, harvested resources, opened crates). All of these are saved with the world slot and load after a restart: vehicle positions, condition, parts, fuel and storage; discoveries, rewards, revealed places, fog, waypoint, markers, charts, visited islands, blueprints and exploration stats.

### Quests (new)
- **Vehicles:** *Wheels in the Sand* (find a vehicle), *Back on the Road* (restore a land vehicle), *Seaworthy* (restore a boat), *The Supply Truck*.
- **Exploration:** *Ghosts of the Old Camp*, *The Hidden Grove*, *Signal on the Hill*, *Underground*, *The Fuel Depot*.
- **Islands:** *New Horizons* (reach a new island).
- **Island NPCs:** two quests each from Tala, Bjorn, Echo, Nanuq and Vex.

All of these update automatically from real actions.

### Multiplayer
- **Shared terrain:** everyone in a shared world sees the same places and vehicles, because the island generation is deterministic.
- **Vehicle permissions:** repairs, refuelling and entering go through the server and need building permission. Visitors can look but not touch, and only one driver is allowed per vehicle.
- **Live driving:** other players see a vehicle move in real time. Its final position, condition and fuel are stored on the server.
- **Vehicle storage** works like shared storage boxes, with the same permission rules.
- **Team discoveries:** a place you discover is marked on your team mates' maps, without giving them the reward.
- **Pending:** travelling between islands *in a shared world* is not available yet. The travel screen says so, and you can only travel in single-player worlds.

## Part 6: wildlife, enemies, survival threats and world events

### Wildlife
- **Animals:** 12 animals — deer, rabbit, wild boar, fox, seabird, sea turtle, fish, monkey, mountain goat, penguin, ghost owl and lava lizard. Each has its own procedural model, with animated legs, wings, tail and head (flying, swimming and sleeping poses), its own call, a habitat preference (grass, forest, hills, beach, water, ruins) and its own active hours (day, night or any).
- **Behaviour:** every animal runs a real state machine with the states **idle, wander, eat, drink (walks to water), sleep, alert, flee, investigate, hide and return home**.
- **Reactions:**
  - You are detected sooner when sprinting or driving, and later when crouching.
  - At night, prey notices your light from further away.
  - Herds panic together.
  - Prey flees from predators.
  - Foxes and monkeys follow you out of curiosity.
  - Turtles hide in their shells.
  - Boars charge if you corner or hit them.
  - Storms send animals under cover.
- **Movement:** animals steer around obstacles, detect when they're stuck (and teleport home as a last resort), and stay inside the island.
- **Hunting:** left click swings your equipped tool. Hunted animals drop raw meat and hide, which you cook at a campfire. Turtles and penguins are protected.
- **Observing:** hold **V** with an animal in the centre of the screen to record it in the **Wildlife journal** (Journal → WILDLIFE), which lists species, behaviour, danger and conditions.
- **Habitats:** each island has 2–3 wildlife habitats (for example *Turtle Nesting Beach* or *Goat Cliffs*) plus a predator den. They are map locations you discover, and animals spawn around them.
- **Rare animals:** a rare animal for each island (White Stag, Golden Monkey, Great Ram, Spirit Owl, Crystal Fox, Ember Lizard) appears only during a Rare Animal Sighting event.

### Predators & enemies
- **Predators:**
  - Desert: coyote.
  - Mountain and Snow: grey wolf, in packs.
  - Jungle: jaguar, which stalks quietly and gives little warning.
  - Forgotten Island: Shade Stalker, rare and only at night.
  - Dangerous Island: ash hound, which fire doesn't scare.
- **How predators behave:** each has a territory, an awareness range and a warning phase (it faces you and growls before charging). Then it chases, with packs chasing together. It **retreats** from torches, flashlights, campfires and shelter, or when badly hurt, and gets a cooldown afterwards. It gives up if you leave its territory or drive away.
- **Enemies** guard posts and use **patrol → investigate (they hear sprinting and engines) → alert → chase → search → return**:
  - Ruin Sentinel at the ruins.
  - Shore Crusher, which patrols beaches at night and gives up when you leave the sand.
  - Ash Golem at the volcano.
  - Frost Wraith, which comes out at night and in snowstorms.

  Each enemy has its own look, health and damage. A defeated guardian stays gone for a day or more.
- **Balance:**
  - No predators or enemies on Desert Island during day 1.
  - Strength and caps grow per island (Desert ×0.8 … Dangerous ×1.35) and slowly with days survived.
  - There are more predators at night and in fog.
  - Predators never spawn near the Survivors' Camp or your buildings, or in front of you.
  - Packs never push an island over its cap.

### Survival threats, weather & night
- **Weather:** each island has its own climate and weather mix: clear, overcast, rain, storm (thunder, lightning flashes, wind), fog, snowfall, snowstorm, heatwave and ashfall. Weather changes visibility, sky and light, sound, and an on-screen rain, snow or ash overlay.
- **Body temperature:** it follows the island's day/night air temperature, the weather, wind, wetness, altitude, sunshine, campfires, torches, shelter and herbal tea.
- **Cold:** stamina recovers more slowly and you get hungry faster. **Freezing** costs health.
- **Heat:** thirst drains faster. **Heatstroke** costs health and caps stamina at 60 %.
- **Other hazards:**
  - Ashfall's toxic air hurts you outside.
  - Storms slow you down, put out exposed campfires and wear down buildings.
- **Fairness floor:** a campfire **or** shelter always keeps you from freezing; both keep you comfortable.
- **Shelter:** roofs, floors overhead, lean-to shelters, caves and closed vehicles count as shelter. The status panel shows Sheltered / Wet / Cold / Hot.
- **Night:** it is darker with shorter visibility. Predators and night enemies come out, prey sleeps, NPCs go to bed, and owls and howls fill the soundscape. Torches and the new **Flashlight** light the way and keep most predators back.
- **New items:** raw and cooked meat, animal hide, herbal tea (keeps you warm for 4 hours) and a flashlight (needs a workbench and a car battery).

### Alerts & HUD
- **Danger ring:** arrows around the screen centre point to aware or chasing creatures, with their distance.
- **Target status:** the nearest hostile creature's state and health.
- **Hit feedback:** a red flash and camera shake when you are hit.
- **Conditions chip:** weather, air temperature and body temperature, under the clock.
- **Event tracker:** shows the current world event with a timer and distance.
- **Quest danger:** a warning appears when your tracked quest leads near a known predator den.
- **Alert stack:** at most 3 at once, each with its own cooldown, so warnings don't flood the screen. Every alert comes from a real game event (being noticed, being chased, weather, temperature, ash, events).

### World events
There are eight event types: **Heavy Storm, Wildlife Migration, Supply Drop, Abandoned Camp, Rare Animal Sighting, Mysterious Lights (night), NPC Expedition and an island-specific Environmental Event** (heatwave, monsoon, rockslide exposing ore, unnatural fog, cold snap, earth tremor opening sulfur vents).

- **Every event has:** a trigger, a duration, a location shown on the map, a notification, a gameplay effect and a reward or consequence. For example, Mysterious Lights wake the ruin guardians.
- **No excessive repeats:** each type has its own cooldown, and the same type never runs twice in a row.
- **Saving:** a running event is saved and resumes after loading.

### Quests (new)
- *The Naturalist* — observe 3 species.
- *Where They Live* — discover a habitat.
- *Once in a Lifetime* — observe a rare animal.
- *Weather the Storm* — survive a storm event.
- *Stand Your Ground* — drive off a predator.
- *A Hearty Stew* — bring cooked meat.
- *Uncharted Territory* — explore 40 % of an island.
- *Smoke on the Horizon* — search an event camp.

All of these update automatically.

### Multiplayer
- **Wildlife:** the room host runs the wildlife and enemy AI, so there is exactly one set of creatures with no duplicate spawns. The server relays it to everyone 4 times a second.
- **Combat:** guests' attacks are forwarded to the host. Predators hurt whichever player they reach. Loot goes to the player who lands the final blow.
- **Weather and events:** the **server** decides weather and world events for shared worlds, so everyone sees the same thing. Shared rewards (supply drops, camps) can be claimed only once per world, and personal rewards once per player. NPC expeditions and night-only events run in single-player only, because NPCs and the clock are per player.

### Saving
Weather, body temperature and wetness, the wildlife journal, habitat populations, defeated guardians' respawn timers, the running world event, event history and cooldowns, and all new stats and quests are saved. Individual animal positions are not saved: they regenerate around habitats.

### Performance
- AI updates every frame near you, 5 times a second at mid range and once a second far away.
- Animation runs only within 75 m. Creatures beyond 140 m are hidden, and further away they despawn.
- Creature models are pooled and reused.
- Spawning is capped per island, with fewer animals in storms.
- At most 3 creature sounds play per second.

In the software-rendering test browser, adding 50 extra animals changed the frame rate by about 1 FPS.

## Part 7: farming, food, cooking and animal farming

### Farming
Build farm pieces from the new **Farm** tab in Build Mode (B):

| Piece | Crop spots | Notes |
|---|---|---|
| Farm Plot | 4 | 2×2 m bed, soil 40 % |
| Crop Row | 4 | a 4 m row |
| Raised Bed | 3 | richer soil (60 %) that holds water longer |
| Farm Field | 9 | 4×4 m |
| Greenhouse | 9 | stays at 18 °C or warmer, no frost or storm damage, grows 15 % faster, no rain inside |

To farm a spot:
1. **Till** it with a Garden Hoe in your backpack.
2. **Plant** seeds.
3. **Water** it with a Watering Can.
4. **Fertilize** it (optional).
5. **Harvest** it. You get produce, a chance to recover seeds, and crop waste.
6. Replant. The soil stays tilled.

Aim at a spot: **E** does the next sensible action, and **Q** opens the plot panel. The panel shows each spot's stage, growth %, moisture, health, fertilizer, the hours left and why growth is slowed. It also lets you choose seeds and fertilizer, and has Water all / Harvest all.

**Crops:** wheat, carrot, potato, berry bush, cabbage, tomato, corn, rice, pumpkin and watermelon. Each has its own seed item, growth time, water use, temperature range, yield and seed-recovery chance. Berry bushes and tomatoes regrow after harvest. Every crop has six visible stages (Seed → Sprout → Small → Growing → Mature → Harvestable) with its own 3D model per crop type, and plants grow smoothly between stages.

**What controls growth:** time, soil moisture, temperature from the island climate and the weather, soil quality, fertilizer, plant health and the island (Dangerous Island is −25 %). A scarecrow within 8 m adds +5 %.
- Growth **stops** when the soil is too dry, or rice isn't flooded, or it is too cold.
- Growth **slows** when the soil is waterlogged or it is too hot.
- Plants that stay dry or frozen lose health and **wither**. Ripe crops left unharvested slowly spoil.

**Water:** soil dries according to the crop and the heat, and rain waters outdoor plots. Wet soil looks darker and dry soil looks pale. The Watering Can holds 12 water, shown as its durability bar. Refill it with the can equipped at the spring or a rain collector, or at a **Water Barrel**, which fills with rain and takes clean water bottles.

**Fertilizer** is made at a Compost Bin from crop waste, plant matter, burnt food and the manure you get from cleaning pens:

| Fertilizer | Growth boost | Lasts |
|---|---|---|
| Basic Compost | +15 % | 30 h |
| Organic Fertilizer | +30 % | 40 h, plus better quality |
| Advanced Fertilizer | +50 % | 48 h, plus top quality (made at a workbench) |

All fertilizers also improve the soil.

### Animal farming
**Building a pen:** build an Animal Pen (6 space) or a Large Pen (12 space). Put a **Feeding Station** and a **Water Trough** inside it, plus an optional **Animal Shelter**. Flower beds nearby make animals a little happier.

**Animals** come in crates from Rosa, released into a pen with Q at the pen:

| Animal | Space | Gives | Needs |
|---|---|---|---|
| Chicken | 1 | eggs | — |
| Goat | 2 | milk | an empty bottle |
| Sheep | 2 | wool | Shears |
| Cow | 3 | milk | an empty bottle |

Each animal has food, water, rest, health and happiness.
- **Eating and drinking:** animals eat from feeders (feed, wheat, corn, cabbage, carrots, crop waste) and drink from troughs by themselves. Troughs also fill with rain.
- **Rest:** animals sleep at night, and rest much better with a shelter.
- **What hurts them:** dirty pens and storms without a shelter.
- **Products** appear only while every need is met. Otherwise the animal shows the reason, for example "hungry", "thirsty" or "tired".
- **Care actions:** collect products, **Pet** for extra happiness, **Clean pen** for manure, and Put in crate to move an animal.

The Animal care panel shows name, type, health, food, water, rest, happiness and product status for every animal. In the world, animals wander, walk to the feeder or trough when they need to, lie down at night and make sounds.

### Cooking
There are five cooking stations:

| Station | Heat |
|---|---|
| Campfire | its own fire (the old quick-cook list is still there) |
| Cooking Pot | must be within 2 m of a lit campfire |
| Basic Grill | burns wood: 2 h of fuel per wood |
| Improved Kitchen | burns wood |
| Food Preparation Station | no heat needed, never burns |

How to cook:
1. Place ingredients on the station (or let COOK place exactly what the recipe needs).
2. Pick a recipe and a heat level (low, medium or high).
3. Cook, and watch the progress bar.
4. Collect the food.

**Burning:** food left on the heat after it is done burns, and faster on high heat. Delicate dishes (soups, porridge, omelettes, pies) burn on high heat. Burnt food is barely edible but can be composted. Rain puts out uncovered outdoor fires until there is a roof over them.

**Recipes:** there are 22, each with ingredients and quantities, stations, time and output quantity. Some are known from the start. Others unlock with farming levels or are taught by **Pip** for coins once he knows you. The **recipe book** lists every recipe and its effects.

**Food effects:** cooked meals restore hunger, thirst, health and **stamina**. Hearty meals add a **timed buff** that makes stamina recover faster, shown as a "Hearty Meal" status. Raw potatoes, eggs and fish hurt a little. Watermelon and fruit salad are very hydrating, and milk restores thirst and hunger.

### Farm storage
These pieces only accept certain items, and the filter is enforced on the server in shared worlds:

| Storage | Slots | Accepts |
|---|---|---|
| Seed Box | 24 | seeds |
| Crop Crate | 30 | crops |
| Pantry | 30 | food, drinks and ingredients |
| Farm Tool Rack | 8 | tools, fertilizer and feed |
| Storage Shed | 60 | anything |

Stacking, drag and drop and transfer work as with other storage. In single player, Q at a storage piece sorts it.

### Progression
You earn **Farming XP** for every real farm action, for 5 levels: Beginner Grower → Gardener → Homesteader → Rancher → Master Farmer. Levels unlock:
- build pieces (raised beds, compost bin, cooking stations, pens, greenhouse, farm field, large pen, kitchen, storage shed, decorations)
- recipes
- seeds and animals in the shops
- shears and advanced fertilizer

Journal → **FARM** shows your level, the next unlocks, your farm record and the XP table.

### NPCs and quests
- **Lena** (farmer) now trades. She sells seeds by your farming level, plus a hoe, watering can and compost, and buys crops.
- **Pip** (cook, new) teaches recipes, sells fish, eggs and flour, and buys meals.
- **Rosa** (animal caretaker, new) sells chickens, goats, sheep, cows, feed and shears, buys eggs, milk, wool and manure, and checks on your animals once a day.
- **Mira** buys produce too.

14 farm quests update automatically from real actions: First Seeds, Keep It Wet, First Harvest, Rich Soil, A Growing Farm, Market Day, Under Glass, A Home for Animals, Feeding Time, Happy Animals, Room to Roam, Kitchen Basics, Soup for the Camp and Island Feast.

### Multiplayer
In shared worlds the **server owns farm state**. It runs `js/data/farmdata.js`, the same pure rule set as the browser.
- **Growth:** crops, animals and cooking advance on the server every 5 s (30 s = 1 game hour). When a room starts again, its farms catch up for up to 72 h.
- **Actions:** every farm action is a request to the server. The server checks permissions and computes the result once, so two players harvesting the same spot at the same moment get the crop only once.
- **Permissions:** players with build permission can tend farms; visitors can only look and pet animals.
- **Farm rules:** the world owner can switch between **shared farms** (anyone with build permission harvests and collects) and **private farms** (only the builder of a farm piece, or the world owner, harvests and collects) in Journal → FARM.

### Saving
Everything farming-related is saved with the structures it belongs to, including on other islands you travel away from:
- plots, crops, growth, moisture, health, fertilizer and soil
- animals and their needs and products, pen cleanliness, feeder food and trough and barrel water
- cooking jobs and ingredients on stations

Learned recipes, farming XP, the meal buff and storage contents are also saved. When you come back after sleeping, travelling or reloading, farms catch up on the time you were away (up to 72 h, using the island's average weather).

### Performance
- The farm simulation runs twice a second in game-hour steps. Visuals update 4 times a second and only rebuild a crop's model when its stage changes.
- Crop meshes are shared per crop and stage.
- Animals are animated only within 70 m.

## Part 8: inventory, equipment, loot and item progression

### Item database
- **One item list for everything.** `ITEMS` in `js/data/gamedata.js` is the only place items are defined, and `js/data/itemdb.js` (`ItemDB`) is the one way systems read them. A data test checks that there are no duplicate IDs and that every recipe, loot table, build cost and NPC shop points at a real item.
- **What every item has:** a unique ID, name, description, icon (rendered from its 3D model), category, rarity, stack limit, weight, type and value. Where they apply, the item view also shows crafting requirements, unlocks and what using it does.
- **14 categories:** Resources, Tools, Food & Medicine, Water & Drinks, Seeds, Farming, Building Materials, Crafting Materials, Equipment, Clothing, Storage Items, Vehicle Parts, Collectibles and Quest Items. The category rail in the inventory filters by them.
- **Rarity (Common → Uncommon → Rare → Epic → Legendary) changes gameplay, not just colours:**
  - **Look:** a coloured slot border, name and tag.
  - **Discoveries:** your first uncommon find gets a toast, and rare-or-better finds get a banner with a sound.
  - **Value:** rarer items are worth more when sold.
  - **Loot:** loot tables are weighted by rarity, and **luck** shifts the odds toward rarer items.
  - **Progression:** finding 3 rare items unlocks the *Collector* milestone, which gives the Large Backpack recipe.
  - **Collection:** the inventory's COLLECTION tab tracks every item you have discovered.

### Inventory
The grid has these controls:
- the category rail, a text search, a rarity filter, and sorting by category, rarity, name, weight or quantity
- a hotbar (slots 1–6), drag and drop, and stack merging
- **Split…** with an amount slider (right-click splits in half)
- **Shift-click** to quick-transfer between your bag and an open storage
- drop, discard and a drop zone

Adding items is all-or-nothing: an add either fits completely or adds nothing, and callers drop the rest on the ground, so items are never lost or duplicated. Moves check the target slot and storage filters, and quest items can't leave the quest pouch.

The **item detail** panel shows name, icon, rarity, category, description, quantity, weight, condition, value, usage, requirements and what the item is used in. It only shows actions the item supports: Use/Eat/Drink/Study, Equip/Wear/Take off, Repair (kit or workbench), Upgrade, To hotbar, Transfer, Split, Drop and Discard.

**Weight:** every item has a weight. You can carry 60 kg, plus what your backpack and cargo pants add. Over capacity you are 15 % slower and use more stamina; over 150 % you are 40 % slower and cannot sprint. This shows in the inventory and as a status effect.

### Equipment and clothing
- **Slots:** Head, Body, Hands, Legs, Feet, Backpack, Tool (your hand tool) and two Accessory slots, shown in a paper doll around a **live preview of your character** with the clothes you are wearing.
- **Equipping:** drag onto a slot, double-click, or press WEAR. The wrong slot or a non-wearable item is refused with a reason, and wearing something in an occupied slot swaps it out.
- **16 clothing pieces** (straw hat to scrap armor) and **6 accessories** (shell necklace to the legendary Captain's Compass). Their stats really change the game:

| Stat | What it does |
|---|---|
| Armor | less damage from attacks; the armor wears out |
| Cold / heat protection | changes your felt temperature |
| Rain protection | you soak more slowly |
| Speed | faster movement |
| Sprint stamina | sprinting drains less stamina |
| Gathering | more bonus finds while gathering |
| Tool wear | your tools wear out more slowly |
| Luck | better loot odds |
| Carry | more carry capacity |
| Attack | more melee damage |

The Miner Helmet lamp lights up at night and keeps predators wary.

- **Wearing out:** clothing has a condition. It wears down as it protects you (hits for armor, walking for boots, tool use for gloves, weather for warm or rain gear). Worn-out pieces stop giving bonuses until you repair them.
- **Appearance:** your character's look updates with what you wear (hat, shirt, trousers, shoes, gloves, necklace, goggles and a backpack sized by tier). Other players see it too.
- **WARDROBE tab:** your clothing inventory, three **saved outfits** (save the current outfit / put it on) and your character's base outfit from the character system. Clothing recipes unlock through the Tailor, Hunter, Smith and Gatherer milestones and the Armor Blueprint.

### Backpacks
There are five tiers:

| Backpack | Slots | Carry | How to get it |
|---|---|---|---|
| Basic | +3 | +15 kg | Gatherer milestone |
| Small | +6 | +25 kg | Handyman milestone |
| Medium | +10 | +40 kg | Hunter milestone: collect 4 hides |
| Large | +14 | +60 kg | Collector milestone: find 3 rare items |
| Advanced | +20 | +90 kg | Pack Blueprint, found in loot |

Swapping or taking off a backpack checks first that everything fits. Your items stay where they are and nothing is ever lost.

### Tools, repair and upgrades
- **Repair:** tools, clothing and backpacks have a condition (Pristine/Good/Worn/Damaged). Repair them with a **Repair Kit** (+40 %, anywhere) or fully at a **workbench** with materials from the item's recipe.
- **Tool upgrades (workbench)** consume the old tool: Stone Axe → Iron Axe, Pickaxe → Iron Pickaxe, Stone Hammer → Iron Hammer (builds 60 % faster), Knife → Machete, Hoe → Iron Hoe, Watering Can → Large Can (24 water).
- **Other upgrades:** **Storage Expansion Kits** add +10 slots to a storage container, twice per container. Backpack tiers raise backpack capacity.
- **Animations:** tools still use the gather and build animations, and repairing plays the build animation.

### Loot
Every loot source has a table in `LOOT_TABLES`:

| Source | Table |
|---|---|
| World crates and chests | `crate`, `chest` |
| Bonus finds while gathering trees, rocks and scrap | `find_*` |
| Exploration locations, by type | `loc_camp`, `loc_cave`, `loc_secret`, `loc_supply`, `loc_other` |
| Event supply drops and abandoned camps | `event_supply`, `event_camp` |
| **Hidden caches**, 3 per island, a new world discovery | `discovery_cache` |
| Quest rewards (bonus roll) | `quest_bonus` |
| NPC gifts | `npc_gift` |

How loot works:
- **When it is rolled:** a container rolls once, on first open. Luck, island difficulty and any fixed contents all count.
- **Loot window:** you take items one at a time or all at once. Whatever doesn't fit stays in the container and is saved.
- **Opened containers:** a container counts as opened only when it is empty, and it never refills.
- **Shared worlds:** the first player to open a container claims it on the server, so a second player gets "Someone already looted this".

### Quest items
Quest items live in a separate **quest pouch** (12 slots, no weight).
- **Protected:** they cannot be dropped, discarded, stored, traded or sold, and the server rejects them too.
- **Removed only by their quest:** when the quest uses them, or when it is claimed or abandoned.
- **Visible:** the QUEST ITEMS tab shows each one with its quest.

Three new quests use them:
- **A Letter for Rusty:** Tom gives you a letter to hand over.
- **Mira's Locket:** the locket appears near Turtle Beach when you accept the quest.
- **The Ship's Log:** three pages appear across the island. If you abandon the quest, the pages disappear; if you accept it again, they come back.

### Storage
All storage containers use the same filters, capacity, permissions and saving:
- wooden boxes, farm storage and storage sheds (with expansions saved)
- vehicle storage
- clan storage
- shared-world storage, which goes through the server

### Economy
- **Prices:** base prices come from the item database (rarity raises value).
- **Who buys what:** Mira buys and sells clothing, accessories and repair kits; Rusty buys tools.
- **Checks:** shop locks still apply. Amounts must be whole numbers, and you cannot sell more than you have.
- **Quest items:** cannot be sold.

### Multiplayer
- **Your gear:** what you wear is sent with your player state. The **server checks** that every item exists and fits its slot, and drops anything forged, so other players see your real outfit.
- **Server-side checks:** storage permissions, storage expansions (owner/builders only, at most 2), quest items (never stored, donated or traded) and stack-size limits on storage and trades.
- **Loot containers** can be claimed only once per world.
- **Not on the server:** as before, each player's backpack is saved on their own device (see Known limitations).

### Saving
Saved and restored:
- bag contents with quantities and condition, worn clothing and accessories with condition, backpack type and capacity
- saved outfits and sort mode, the quest pouch, the item collection, learned blueprints and storage expansions
- container states, including partly looted ones, and which quest pickups you have already collected

## Part 9: story mode, quests, missions and 100-day progression

### The story
A 100-day mystery told in **10 chapters**. The chapter changes with the in-game day:

| Days | Chapter |
|---|---|
| 1–10 | The Beginning |
| 11–20 | Establishing a Base |
| 21–30 | The Unknown |
| 31–40 | Beyond the Desert |
| 41–50 | Lost Survivors |
| 51–60 | Island Secrets |
| 61–70 | Expansion |
| 71–80 | The Mystery |
| 81–90 | Final Preparation |
| 91–100 | Final Chapter |

- **Chapter card:** each new chapter shows an intro card with its goals (a chip on the HUD shows the current chapter).
- **Main quest chain (26 quests):** each main quest needs the previous step *and* a minimum day. It starts by itself, is tracked on the HUD and cannot be abandoned.
- **Flexible pace:** finish a chapter early and the next main quest waits for its day; side quests, missions and exploration stay open the whole time. Fall behind and the chain simply continues from where you are.
- **The mystery** is revealed piece by piece: the radio tower, the abandoned camp, Old Tom's secret, the Wayfarer ruins, the Halden Expedition, the Tidestone and the Storm Wall. The final chapter asks you to craft the **Beacon Core** from three Tidestone shards (spread over Snow, Forgotten and Dangerous Island) and use it in the **Caldera Vault**.

### Quests
- **One quest engine (QuestManager)** runs every quest: NPC side quests (Parts 4–8), the main story and the mission board.
- **Categories:** Main Story, Side Quests, Survival, Exploration, Building, Farming, NPC, Island and Missions; multiplayer group missions are listed in the Story tab.
- **What every quest has:** id, name, description, objectives with quantities and live progress, status, requirements (quests, friendship, **day**), rewards, giver, location and completion conditions.
- **Statuses:** Locked, Available, Active, Ready to claim, Completed and **Failed**.
  - Timed missions fail when their deadline passes.
  - Some missions fail if you die.
  - Repeatable and timed missions can be accepted again.
- **New objective types:** `discover` (story discovery), `friend` (relationship level), `quest` (another quest finished), `day` (survive until a day) and `flag` (a story event happened). These sit alongside the existing stat, visit, location, island, talk, deliver, give, quest-item, vehicle, journal and fog objectives.
- **Progress updates from real gameplay:** gathering, crafting, building, farming, cooking, trades, exploring, NPC talks, weather, travel and deaths.
- **Quest items** can be spread over several islands (e.g. the Tidestone shards). They are picked up into the quest pouch, keep counting after being handed to an NPC, and are removed when the quest is claimed.

### Quest journal
Journal → **QUESTS**:
- Category filter chips with active counts.
- Groups: active, ready, available, failed, completed and locked.
- For each quest: objectives with progress, requirements, rewards (items, coins, XP, friendship, sea charts, blueprints, recipes), giver and **location**.
- Time-limit, fail-on-death and repeat information.
- Buttons: track/untrack, claim, and accept for mission-board missions.

The tracked quest is shown on the HUD. Its locations, quest-item pickups and nearby story notes appear on the map (M), using the existing map filters.

### Mission board
13 missions, accepted in the Journal (QUESTS → Missions, or STORY → MISSIONS):
- collect resources, craft items, build structures, discover locations, explore islands
- find NPCs, complete trades, farm crops, gather food, restore vehicles
- a survival challenge that fails if you die, world events, and a **timed** challenge

Most can be repeated. Each repeat has its own reward key (`quest:<id>#<n>`), so a reward can never be paid twice.

### Daily missions
- **Three missions a day**, picked from a pool of 13 using the world seed and the day, so they are the same after a reload.
- Progress only counts what you do **that day**.
- **Claim** gives the reward once.
- **At the daily reset:** completed but unclaimed missions are paid **once**, unfinished ones are marked failed, and the day goes into the history.
- A day's list is generated only once and saved, so reloading cannot reset or reroll it.

### NPC storylines
14 NPCs have a background and four story stages, one per relationship level:

> Stranger → Acquaintance → Friendly → Trusted

- **"Tell me about yourself"** in the dialogue reveals each stage you have earned.
- **Memory:** NPCs mention quests you finished for them, once.
- **Story progress:** NPCs comment on the current chapter, once.
- **Key conversations** (Tom, Tala, Bjorn, Echo, Nanuq, Vex at Friendly) are recorded as story discoveries.
- Their questlines are the Part 4–8 NPC quests plus the main-story steps they give (Tom, Echo, Rusty).

### Island story
Each of the six islands has its own story part:
- chapters and main quests
- NPCs and quests
- discoveries (notes, ruins, hidden locations) and landmarks
- resources, threats and caches (from Parts 5–8)

**Island access:** you reach an island with its sea chart. Charts come from exploration, as before, and the main story now also grants the charts it needs: Jungle, Mountain, Forgotten, Snow and Dangerous Island. The Story overview shows each island's state and its discovery count.

### Discovery journal
28 story discoveries. Each has a real trigger:
- reading a **note, journal or glyph** placed in the world (resource type `note`)
- discovering a location, ruin or hidden place
- an NPC conversation at a friendship level
- claiming a quest
- obtaining an item
- experiencing a storm
- a story flag
- reaching a day

Journal → STORY → **DISCOVERIES** groups them by island. Entries you have not found show as "???"; found ones can be re-read.

### Story events
10 one-time events, each tied to a day, discovery, quest, island count or story flag:
- first mystery and first survivor
- abandoned camp and a new island
- survivor groups and the season of storms
- the hidden vault, the truth and the final event

Each fires exactly once and is saved. When an old save is loaded, events whose day has already passed are recorded quietly instead of replayed.

### Endings
Endings are decided at **Day 100**, and any ending earned later is added then:

| Ending | Requirements |
|---|---|
| **The Survivor** | main story plus 100 days |
| **The Keeper** | Tidestone mended plus 24 discoveries |
| **The Founder** | 80 structures, 6 NPCs at Friendly or better, farming level 3 |
| **The Navigator** | all 6 islands visited and 35 locations discovered |
| **Legend of the Islands** | all four other endings with at most 3 deaths |

- **Castaway:** if none is met, you get this one.
- **The ending screen** shows final statistics: days, deaths, quests, main story, discoveries, islands, structures, crops, meals, items, dailies and playtime.
- **Reviewing:** you can review it any time (STORY → ENDINGS).
- **Saving:** earned endings are saved in the world and in your profile.

### Progression screen
Journal → **STORY → OVERVIEW** shows:
- day x/100 and the current chapter with its goals
- progress for each chapter
- the current main quest, and side quest and mission board counts
- today's daily missions with claim buttons
- discovery progress and the island list
- NPC storyline progress
- the final objectives (live ending requirements)

### Rewards
**RewardManager** pays every reward:
- **Reward types:** items (dropped at your feet if the bag is full), loot rolls, coins, XP, friendship, sea charts (island access), blueprints, cooking recipes, milestone unlocks and flags.
- **Paid once:** each payment is recorded in a saved ledger with a unique key. Double clicks, reloads, re-reads and repeated events cannot pay twice.

### Multiplayer
- **Shared discoveries:** the server records each story discovery once per world and sends it to everyone in the world (marked "discovered by …", no reward).
- **Individual quests:** main-story, side-quest and daily progress stay personal to each player.
- **Group missions:** the Great Well, the Granary and the Signal Fire are a camp stockpile kept **on the server**.
  - Donating needs build permission.
  - The server only accepts what is still missing.
  - Progress is sent live to everyone.
  - Only contributors can claim, and **each player only once**. The server refuses a forged second claim even if the client's ledger was wiped.

### Saving
Saved under `story` in the world save (and per shared world on your device):
- chapters seen, events, flags and the story log
- discoveries, daily missions and their history, and the reward ledger
- NPC story stages and what NPCs have already said
- endings

Quest states (including failed, repeat counts and deadlines) are saved with the quests, as before. Saves from Parts 1–8 load normally and start the story from the current day.

## Android and Windows versions (one game, two platform builds)
Both versions are the **same game project**: the same world, islands, characters, items, inventory, missions,
clans, buildings, vehicles, NPCs, multiplayer rules, progression and server. Only a thin platform layer
(`js/managers/PlatformManager.js`) and the native wrapper differ.

**Platform layer (in the shared game)**
- Identifies the platform (`android`, `windows`, `mobile-web`, `desktop-web`) and wrapper (Capacitor, Electron, installed web app, browser).
- Picks the default graphics on first start. Android: low/medium, 70–90 % resolution, 30–60 FPS cap, shadows every 2nd frame, no MSAA, adaptive resolution, battery saver. Windows: chosen from the GPU (dedicated → high/ultra, integrated → medium, software → low), no FPS cap. Everything stays changeable in Settings.
- Android: hardware back button, landscape (a "turn your device" screen in portrait), notch-safe margins, vibration, audio paused in the background, adaptive resolution (steps down when the frame rate stays low, e.g. a hot phone).
- Windows: native fullscreen/windowed (F11), window size presets, SAVE & EXIT GAME.
- Settings › Gameplay › Cross-platform matchmaking: All platforms (default) or Same platform only.

**App lifecycle**
- Leaving the app (Android home button, phone call, screen off, Windows minimise/close): the game saves at once. Single-player then waits in the pause menu; online worlds keep running on the server.
- On the next start the lobby offers CONTINUE for that island.
- Android: fullscreen with hidden system bars, and the screen stays on while the game is open (native MainActivity). The installed web app uses the browser's screen wake lock during gameplay only.
- Windows: closing the window waits for the save (at most 4 s). A crashed page reloads once.
- If the server can't be reached at start-up, the game retries 4 times (after 3, 6, 9 and 12 s).
- Graphics now has an **Auto** option: the level the platform layer picks for this device.
- Touch: in deep water Jump becomes "Swim up" and Crouch becomes "Dive".
- Build helpers: `create-keystore.bat/.sh` (the passwords are typed into keytool, never stored in the project) and `build-android.bat/.sh` produce IslandSurvival100-debug.apk, IslandSurvival100.apk and IslandSurvival100.aab. `build-windows.bat` produces IslandSurvival100-Setup.exe and IslandSurvival100-Portable.exe.

**Cross-platform play and saves**
- The game server records each player's platform (whitelisted) and shows 📱 / 🖥 in name tags, room lists and the match roster. The platform never grants anything; all validation is server-side.
- Touch aim assist never turns toward a human player.
- One account works on both: account settings (language, audio, camera, gameplay, accessibility, combat, key bindings) follow you. Graphics, performance, display and touch layout stay with the device.
- Cloud saves keep revisions: a device with an older copy can't overwrite a newer save, so items can't be duplicated by switching devices.

**Builds** — `node tools/build.js [--server wss://host/ws] [--zip]`
| Output | Folder | Final step (needs tools that are not part of this repo) |
|---|---|---|
| Installable web app (PWA) | `dist/web` | host it (or run `node server/server.js`); install from the browser |
| Android app (Capacitor project) | `dist/android` | Android SDK + JDK 17 → `npm install && npm run add:android && npm run build:release` → APK/AAB (see `BUILD_ANDROID.md`) |
| Windows app (Electron project) | `dist/windows` | Node 18 on Windows → `npm install && npm run dist:win` → installer + portable .exe (see `BUILD_WINDOWS.md`) |

App id `com.islandsurvival.days100`, version `1.0.0-beta.1` (build 33; Android versionCode 1000033; Windows file version 1.0.0.33). The icons are original artwork (`icons/icon.svg`).

## Final QA stage (bug fixing, testing, release preparation)
See the final report delivered with this build. Status words used there: **PASS** = implemented and tested here; **PARTIAL** = implemented but not fully tested (for example only in a desktop browser's phone emulation); **PENDING** = not implemented; **BLOCKED** = needs a service, host or device this environment does not have.

Fixed in this stage: Bangla ↔ German switching left the previous language on screen; story cards, level-up, rare-find and discovery popups overlapped each other and the mini-map (now one spotlight queue + one notification feed); the notification feed could cover touch buttons on small phones; AI base storages that moved onto land were not moved on clients; storages placed by other players did not carry their owner on clients.

## Parts 29–31: accounts, cloud saves, matchmaking, AI participants, match loot, security, errors

Everything online needs the game server (`node server/server.js`, then open `http://localhost:8787`). Without it the game is a complete single-player game and every online window says it is offline.

### Accounts (Lobby → 🔑 ACCOUNT)
- You start as a **guest** (a device identity from Part 1). **Create an account** (username 3–20 characters; password 8+ characters with letters and a digit, not containing the username) to keep that guest's progress and use it on any device.
- **Sign in** with username + password on any device; **sign out** (this device) or **sign out everywhere**; **change password** (other devices must sign in again).
- Security: passwords are stored only as scrypt hashes with a per-account salt; each device gets its own token, stored only as a SHA-256 hash on the server; a wrong password and an unknown username give the same message; 5 failed sign-ins lock that username for 5 minutes; signing in on another device ends the older session with a message (no duplicate sessions); AI ids can never sign in.

### Cloud saves (Account window, registered accounts)
- Upload / download each world slot and your profile (level, XP, achievements, cosmetics, settings, language). Optional automatic upload after saving (Settings → Gameplay → Cloud sync; at most once a minute).
- Uploads are gzip-compressed, sent in chunks, checked by SHA-256, unpacked and validated by the server, written atomically, and versioned (revision numbers). The previous revision is kept and can be restored (↶). An identical upload is not stored twice. Uploading from a device that is behind the cloud copy is refused as a **conflict** and you choose which copy to keep.
- Local saves: every save keeps the previous one as a backup; a damaged slot loads its backup (with a message); a failed save (device storage full) shows an error and leaves the old save untouched; saves carry a version number (31).
- Limitation: single-player saves are your device's data. The server checks their format, but it cannot stop a modified browser from editing single-player progress. Matches and shared worlds keep their storages on the server.

### Matchmaking and matches (Lobby → MATCH)
- **Find match**: you join the queue; the window shows the real players waiting, free slots (of 20), the AI-fill countdown, or the timeout when AI fill is off, with **Retry** and **Cancel**. Joining twice never creates a second entry; if you are already in a match, MATCH rejoins it.
- A match forms when 20 real players are waiting, or after a short wait; then free slots are filled with **AI participants** (admin setting “Fill match slots with AI participants”). Real players always come first. Up to 10 matches run at once (server capacity, `MAX_MATCHES`).
- Teams: players of the same clan play together, players without a clan play solo, AI participants form AI clans; at most 7 clans per match, each with its own base spot on land.
- **AI participants** are clearly marked everywhere: 🤖 and “[AI]” in their name, an **AI** badge on their name tag, **AI** in the roster (real players show **HUMAN**). They are not accounts. They walk between land points, gather for their clan base at a fixed rate (production cap), explore, and rest at night. They do not fight and cannot be attacked.
- In a match: the HUD chip shows players 👤, AI 🤖 and your ping; click it for the roster (clans, members, online status) and **Leave match**. Dropping your connection reconnects automatically and puts you back in the same match.
- **Match loot**: another team's storage (AI bases included) cannot be opened, only **raided** (after a grace period). The server checks the distance, the transaction id (the same request never pays twice), the item and quantity (whole numbers, never more than is there, never below zero) and a cap of 60 items per player per match; it removes exactly what was taken and tells the owner. Raids never move buildings and never touch level, XP, missions or achievements.

### Errors and connection
- One error banner for sign-in, matchmaking, network, saving, loading, missing files, damaged saves, multiplayer sync and unexpected script errors, with fitting recovery buttons (Try again, Reconnect, Back to lobby, Reload, Retry, Account). Repeats are merged; the game keeps running.
- Connection status in the lobby chip and the in-game match chip (online + ping / reconnecting / offline).

### Admin
- Admin panel → **Matches**: live matches (players, AI, clans, loot actions) and queue sizes (read-only; needs an admin session with the dashboard permission). All other Part 10 tools (players, moderation, reports, content, settings, audit log, backups) are unchanged.

### Not done / limits (Parts 29–31)
- **Islands**: the world has 6 islands (desert, jungle, mountain, forgotten, snow, danger). The planned 10–12 islands need new island content (terrain, places, NPCs, climate, story) — pending.
- **Server-side inventory**: in shared worlds and matches, storage contents are on the server, but the player's own backpack and coin balance are still sent by the client (the market checks the reported balance). A fully server-owned inventory and economy is pending.
- **Hosting**: the server runs locally (Node). Real internet play and real cloud saving need the server deployed on a host with HTTPS/WSS and backups — not available in this environment.
- AI participants do not fight, trade or build structures beyond their base storage.

## Parts 27 + 28: cinematic experience, audio, story expansion, dialogue, UI and languages

### Cinematic intro
- Logo animation on black → ocean approach → orbit around the island → glide down to the beach camp → close-up of **your** survivor waving, with a name card → pull back to the title. It is filmed in the real lobby island with the real character, with dips to black between shots and subtitles in your language. Then the real loading screen.
- Skip with **SKIP**, any key or a tap. Settings → Gameplay → Intro cinematic: **Always** / **First time only** (afterwards only the logo) / **Off**.

### Cinematic moments in the game
- First landfall on an island, a new story chapter, a completed chapter, a hidden place, important missions (main story and chapter challenges), and important clan events (territory war won, clan expedition reward).
- A short camera move with letterbox and a title card; the HUD fades and input pauses; skip with Esc / any key / SKIP. They never take the camera in danger, combat, underwater, while driving or building, during raids or at low health — then only a title card shows. Setting: **Full** / **Cards only** / **Off**; Motion reduction makes them cards. Each moment plays once.

### Audio
- Buses: **master, music, environment, character, effects, voice, UI** (+ combat inside effects) — each with its own slider (Settings → Audio), test buttons, saved with your settings (and your account when online).
- Environment: wind, waves (louder near the shore), rain (heavier, on roofs), thunder, forest rustle that grows with the trees around you, birds/crickets by season and time, cave echo and drips, muffled underwater sound with bubbles.
- Character: footsteps by surface (sand, grass, stone, wood floors, snow, wading water), swim strokes, jumps, landing, eating, drinking, getting hurt.
- Voice: NPCs speak dialogue lines with synthesised speech sounds (no recorded voice acting) on the voice volume.
- Music moods: **menu, lobby, cinematic, exploration, survival** (night, storms, low health/food/water), **mission** (combat, raids, near an expedition target) and **base** (near your buildings), chosen automatically and cross-faded (the old mood fades out while the new one fades in; calm moods are held for a while so music never flickers).
- All music and sound are synthesised in the browser (original; no samples or licensed audio).

### Story and dialogue
- 10 **chapter challenges** (one per chapter, from Tom, Lena, Jonas, Rusty, Koa, Mira and Ada) — optional quests with rewards, including a **clan story event** (join a clan, or befriend three camp survivors when you play alone). Journal → Chapters.
- **Chapter completion**: finishing every main-story quest of a chapter completes it — a cinematic moment and a one-time reward.
- **Chapter conversations**: branching dialogue with the camp NPCs (💬 in the dialogue window). Lines appear word by word (Settings → Accessibility → dialogue text speed; click to show all), the NPC's real face and the portrait show the line's expression, choices can accept the chapter challenge, raise friendship or set a story flag. Your choices and finished conversations are saved; everything is in the conversation history.

### Notifications and UI
- **Spotlight** (top centre): level-up, rare finds, discovery cards and story cards wait their turn — never on top of each other.
- **Feed** (right, under the mini-map): messages, achievements, cosmetics and +items, with category icons and colours (mission, resource, clan, raid, base, trade, achievement, story). It is height-limited so it never reaches the hotbar, and on touch screens it moves left of the right-hand buttons. Important categories are also kept in the bell (notification center).
- UI animations: windows pop in, notifications slide in, buttons press, loading spinner, level-up glow — all off with Motion reduction.

### Languages
- **English, Bangla and German** (Settings → Language; detected from the browser the first time). Translated: menus, settings, HUD, prompts, notifications, item names, categories, chapter cards, story events, chapter conversations, cinematic captions and the new UI. Older quest and NPC small-talk text is still English in Bangla and German (pending translation).
- German A1 learning and German voice commands are part of your separate project “German Voice World”; they do not exist in this game, so nothing here pretends to have them.

### Accessibility
- Text size, UI scale, subtitle size and background, **subtitles on/off** (cinematic captions and speech bubbles; the dialogue window always shows text), high contrast, colour-blind UI, motion reduction, remappable keys, toggle sprint / crouch / observe / block, dialogue text speed.

## Parts 25 + 26: world exploration, underwater exploration, treasure and dynamic missions

Parts 25 and 26 extend the world (`WorldManager`, Part 5 places, the Part 15 map), the player, missions, events and the server. They do not rebuild any of them.

**Files**
- **New:** `js/data/explordata.js` (shared with the server), `js/models/models25.js`, `js/managers/DiveManager.js`, `js/managers/ExpeditionManager.js` and `js/ui/ExpeditionUI.js`.
- **Changed:** `WorldManager` (lakes, rivers, cave-interior ground, water queries), `PlayerController` (swimming hook), `character.js` (swim/dive/tread animations), `AudioManager` (sound zones), `WeatherManager`, `EventManager`, `ResourceManager`, `InventoryManager`, `ExplorationManager`, `MapUI`, `MultiplayerManager`, `GameManager`, settings data, CSS, and `server/server.js`.

### Expanded world (every island)
- **Lake and river:** each island has a lake carved into the terrain. Most islands also have a river that flows from the lake down to the sea and never uphill.
  - You can swim in the lake and wade in the river.
  - Both show on the map as water.
  - Snow Island has no river, because no valid route to the sea was found.
- **New places**, each with a one-time discovery reward that grows with the island tier:
  - **Abandoned settlement:** ruined huts, a well, supplies and a carved clue stone.
  - **Ancient ruins:** columns, a wall, an altar, a chest and a clue stone.
  - **Dense forest:** about 20 harvestable trees and berry bushes.
  - **Resource-rich area:** rich rocks (9 stone each), island ore and scrap.
  - **Hidden place:** a cache, only found up close or revealed by a clue.
- **Existing island features:** beaches, mountains, caves and ruins from earlier parts all stay.

### Underwater exploration
- **Swimming:** walk into deep water (sea or lake) and you start swimming.
  - Controls: WASD swims where the camera looks, Space swims up, C or Ctrl dives. On Android, use the Jump and Crouch buttons.
  - The real character plays new **swim / dive / tread** animations and lies forward in the water. Other players see the same.
- **Air:**
  - You have 35 s of breath.
  - Deeper water uses air faster.
  - Air refills at the surface.
  - With no air left you take drowning damage.
  - An **Oxygen Tank** adds 60 s, used up as its durability.
- **Underwater look:**
  - The camera below the surface gets water fog and a short view distance (16 m, or 34 m with a **Diving Mask**).
  - Light dims with depth and at night.
  - A caustics and bubbles overlay is drawn; reduced effects or low quality turn it off.
  - These are applied as a temporary renderer environment, restored every frame, so weather and day/night keep working.
- **Underwater sound:** the whole mix is muffled, with an underwater ambience bed and bubbles. Birds and crickets stop.
- **Seabed:** kelp (swaying), coral, sea fans and rocks, merged into 3 meshes per island.
- **Underwater resources:**
  - kelp → seaweed (edible, also a crafting fiber);
  - coral → coral fragments;
  - oyster beds → shells, with an 18 % pearl chance;
  - sunken crates with their own loot table.
  - You have to dive close to them to gather.
- **Cold seas:** Snow and Mountain waters chill you. A **Wetsuit** protects.

### Marine life
- **Animals:** reef fish schools, sea turtles, dolphin pods (they leap), manta rays, jellyfish (a sting costs −4 health) and reef sharks.
- **Sharks:** they keep their distance unless you are below 30 % health.
- **Per island:** each island has its own mix.
- **Performance:** only animals within 70 m are simulated or drawn. Low quality draws half of them.
- **Journal:** sightings are recorded. Dolphins also count when seen from the shore or a boat.

### Underwater places (4 + reef per island)
- **Sites:** sunken ship, sunken ruins, underwater cave, abandoned underwater station and a coral reef.
- **Discovery:** they are found only by **diving down** to them, not by passing over them on the surface.
- **Chests:** each site except the reef has a sunken chest. The reef has extra coral and oysters.

### Caves
- **Entering:** every existing cave arch now has an **Enter the cave** prompt. A short fade takes you inside.
- **Layout:** an entrance hall, a tunnel and a deep chamber, built far outside the island with real walls you cannot walk through.
- **Lighting:** dark cave light, glowing crystals as real point lights, and daylight at the exit.
- **Resources:** crystal clusters (Cave Crystal), cave mushrooms, ore and a deep-chamber cache.
- **Hidden discovery:** a carved clue in the deep chamber.
- **The deep chamber** is a place of its own, found from inside only.
- **Sound and weather:** caves have a sound zone (slight echo, drips) and count as shelter, with no rain inside.
- **Light:** a torch, flashlight or the new Dive Light helps.
- **Saving inside a cave** restores you at its entrance.

### Treasure
- **Sites:** each island has 3 buried treasures and 1 sunken treasure (deterministic per island). They are hidden until revealed.
- **Revealing a site:**
  - reading a **carved clue stone** (once each);
  - using a **Treasure Map**, found in chests, sunken crates, caches and treasure.
- **Digging:** hold E with a **Shovel**.
  - Each treasure pays out **once**: a loot table of resources, crafting materials, ancient coins and pearls, plus coins.
  - There is a 25 % chance of an explorer cosmetic you don't own yet: wetsuit top or legs, cartographer's coat, or treasure hunter's pack.
- **History:** a **treasure history** records what was marked and what was dug, with what you got.
- **Shared worlds:** the server rolls the loot and pays each player once per site and world.

### Exploration equipment
- **Diving Mask:** head slot.
- **Swim Fins:** +40 % swim speed.
- **Wetsuit**
- **Oxygen Tank:** accessory.
- **Dive Light:** accessory; lights underwater and in caves.
- **Shovel**
- **Spyglass:** marks the nearest unknown place within 140 m in the direction you look; 25 uses.
- **Dry Bag:** +4 slots.
- **Treasure Map**

All are in the inventory and crafting systems (craft category "Exploration"). Gear wears down as you use it.

### Dynamic exploration missions (Expedition journal, key `,` — comma, or pause menu → EXPEDITIONS)
- **Templates:**
  - find a hidden place;
  - explore a cave's deep chamber;
  - discover an underwater site;
  - visit a settlement;
  - discover a place;
  - collect rare finds (pearls, coral, crystals, seaweed, ancient coins);
  - dig up a treasure;
  - survey (discover 3 new places);
  - spot sea animals;
  - sail to a charted island (single player).
- **Offers** are generated each day from what can actually be done now:
  - the target exists and is not found yet;
  - the source of a resource exists on this island;
  - there is treasure left;
  - the player's level is high enough.
  - Missions already active or done are never offered again.
- **Reward:** XP and coins, scaled with your level, shown before you accept.
- **Limits:** 3 active at a time. Missions expire 72 game hours after accepting.
- **Progress** comes from real play (discoveries, collected items, treasure, sightings).
- **Claiming:** once, through the reward ledger.
- **Saved** with the world.
- **Achievements:** Deep Diver, Treasure Hunter, Into the Depths, Expedition Leader, Marine Biologist. They link to XP and gems.

### Multiplayer exploration
- **Server checks on accepting:** the server validates templates, targets and goals, and refuses single-player-only missions.
- **Rewards:** the server computes the reward itself, keeps at most 3 active missions per player with no duplicates, and pays a claim once per transaction id.
- **Progress:**
  - Discoveries and treasure are counted from the server's own records. Each place counts once per player and world.
  - Collection and sightings are reported by the client, capped and rate-limited.
- **Shared expeditions:** accept with **ACCEPT & SHARE** (+25 % reward).
  - Other players in the world see the expedition in their journal and **JOIN** it.
  - Anyone's progress counts. The server pushes progress to all participants, and each claims once.
- **Clan expeditions:**
  - An officer or the leader starts one: discover 4 places within 40 minutes, in any shared world.
  - Success gives the clan XP.
  - Every member who contributed claims a reward once.
  - Cooldown of 90 minutes.
- **Other:** discovered places are still shared with teammates on the map (Part 5), and swimming is visible to other players.

### Exploration world events
These are added to the Part 6 event system, so they have the same cooldowns, never repeat back to back, and are server-picked in shared worlds.
- **Dolphin Pod Sighting:** watch within 25 m.
- **Washed-up Wreckage:** a temporary salvage pile on a beach, claimed once.
- **Glowing Tide:** at night, 3× pearl chance.
- **Special Expedition:** a time-limited offer at 1.5× reward.

### Map (Part 15)
- **New filters:** 🌊 Underwater places, 💰 Treasure, 🧭 Expedition missions.
- **Shown:** lakes and rivers drawn as water, discovered underwater sites and cave chambers (at their entrance), marked (✖) and dug (💰) treasure, and "You are inside" while in a cave.
- **Mission markers:** a target you haven't found yet only shows a **search area** rounded to 40 m, never the exact spot.

### Saved
- **World save:** discoveries, mission offers, active missions and history, revealed and dug treasure and its history, read clues, explored caves, marine sightings and the deepest dive.
- **Server:** missions, per-world discoveries, treasure claims, shared expeditions and clan expeditions.

### Not done / limits (Parts 25 + 26)
- **Rivers** are shallow channels for wading. There is no current and no waterfalls.
- **Lakes and rivers are only in terrain generated from now on.** Older saves load the new terrain. If an old structure ends up in the new lake, it stays where it was.
- **Caves** are separate interiors entered through a fade, not tunnels dug into the island's terrain. The terrain engine is a heightmap and cannot have overhangs.
- **No player boat-diving gear** (anchoring a boat), no underwater combat, and no fishing with a spear.
- **The mini-map** shows the island, not the cave interior, while you are inside a cave.
- **Collection progress in shared worlds is reported by the client** (inventories are client-held, see Parts 23 + 24), capped and rate-limited by the server.
- **Island travel missions** are single-player only, because shared worlds cannot travel between islands.

## Parts 23 + 24: advanced farming, livestock, food production and economy

Parts 23 and 24 build on the farming system from Part 7 (`farmdata.js`, `FarmManager`, `FarmUI`), the build system (Part 3), the traders (Parts 4 and 19), the NPC workers (Part 19), clans (Parts 4, 9 and 18) and the server. No farm, save or multiplayer rule was replaced. The same pure `Farm` rules run in single player and on the server.

**Files**
- **New:** `js/data/agridata.js` (shared with the server), `js/models/models23.js` and `js/ui/MarketUI.js`.
- **Changed:** `farmdata.js`, `gamedata.js`, `InventoryManager.js`, `FarmManager.js`, `NPCLifeManager.js`, `NPCManager.js`, `NpcUI.js`, `SocialUI.js`, `FarmUI.js`, `UIManager.js`, `MultiplayerManager.js`, `NetworkManager.js`, settings data, the CSS and the "Part 23/24" blocks of `server/server.js`.

### Farming
- **Crops:** 13 in total. The new ones are the banana plant (a tropical "tree" crop that regrows after harvest), onion and sugarcane ("cane"). Each new crop has its own growth time, water use, temperature range, yield and 6 growth-stage models.
- **Weather:** frost, heat, dry weather, rain and the seasons work on the new crops through the existing rules. For example, a banana plant will not grow in the cold.
- **Beehive** (farm level 2): makes honey and beeswax during daylight in dry weather. It is faster with flower beds or crops within 10 m.
- **Water tower:** fills with rain or with water you pour in, then waters dry crop spots and troughs within 10 m. It only uses the water it holds, so it is never free water.

### Livestock
- **Ducks** are new (from Rosa, at farm level 3). They lay eggs.
- **Growth:** animals grow from baby (under 24 h) to young (under 60 h) to adult. Babies and young animals are drawn smaller and produce nothing.
- **Breeding:** two happy, fed, healthy adults of the same kind raise a baby in about 48 h. Breeding is deterministic and has a cooldown. It also needs free room in the pen (12 animals at most).
- **Barn:** counts as an animal shelter for pens within reach. It is also a 40-slot store for feed, crops, fertilizer and resources.

### Food production
- **Cooking house** (farm level 4): a walk-in building with its own stove, which needs wood, and fire effects. It cooks 1.2× faster than a kitchen and can cook every kitchen recipe.
- **6 new recipes:** sugar, berry jam, cheese, onion soup, honey bread and banana smoothie.
- **Dish quality** depends on how fresh the ingredients are and on the heat:
  - ⭐ Excellent gives +1 portion.
  - Good gives the normal amount.
  - 😕 Poor gives fewer portions, and the dish starts less fresh.
- **Food storeroom** (farm level 3): a walk-in stone room that keeps food the longest.

### Food and survival
- **Freshness:** every perishable food has a freshness %, shown as a bar on the slot and in the tooltip. Food loses freshness with game time:
  - in your bag;
  - in storage (slower: pantry ×0.5, crop crate ×0.7, barn ×0.8, food storeroom ×0.3);
  - in vehicle storage and in shared world storages (worked out by the server).
  - The island matters too: cold islands slow it down, hot ones speed it up.
- **Spoiling:** at 0 % food becomes **Spoiled Food**, which you can compost.
- **Stale food** (below 35 %) fills you less (×0.6). It has a 30 % chance to cost 6 health.
- **Using up stacks:** stacks merge at their average freshness, and the least fresh food is used first.

### NPC farm workers
- **Lena (farmer)** harvests, waters and plants using the assigned storage.
- **Rosa (rancher, new job)** collects eggs, milk and wool into the assigned storage. She fills feeders and troughs from it and cleans pens.
- Both have daily caps.
- **Shared worlds:** the server runs this work (`npc_farm`). It checks the NPC's job, the daily cap, your build and storage permissions, and that the farm is within 30 m of the storage. The work is first tried on copies. Every input (seeds, feed, water bottles) must come out of that storage, and every output goes into it. Nothing changes if the storage can't pay or is full.

### Clan and shared farms
- All farm actions in shared and clan worlds go through the server, as before.
- **New production overview** (Journal → Farm): plots, growing and ready crops, animals, waiting products, hives, towers and the new statistics. In shared worlds it also shows a per-player table counted by the server: harvests, products and meals.

### Economy
- **Moving trader prices:**
  - Each day a trader refills half of what is missing, instead of a full reset.
  - Buy prices rise as stock runs low (up to ×1.6).
  - A trader pays less for an item the more of it was sold to them that day (−4 % each, down to 45 %).
  - Shared worlds use the server's prices.
  - The trade window shows ▲ and ▼ trend marks.
- **Player marketplace** (key `.` — Period — or pause menu → MARKETPLACE, lobby → MARKET, or Mira's trade window):
  - **Tabs:** browse and search, sell, my listings, mailbox, history, and a trader price guide.
  - **Escrow:** the server holds listed items. Items can be listed from your bag, or straight from a world storage (fully on the server).
  - **Buying:** you pay from the coin balance the server knows. Items arrive in your **mailbox**. The seller gets the coins minus a 5 % fee in their mailbox.
  - **Claiming:** a mailbox is claimed exactly once.
  - **Every write has a transaction id.** If a request is sent again, the first answer comes back and nothing happens twice.
  - **Limits:** price bounds per item, quest items can't be sold, 10 listings per player, 200 items per listing.
  - **Expiry:** after 72 h, unsold items go back to the seller's mailbox.
  - **History:** listed, sold, bought, cancelled and expired.
- **Clan economy** (Social → Clan → 🪙 ECONOMY):
  - **Treasury:** members deposit coins from their server-known balance. Only the leader pays out, into a member's mailbox.
  - **New storage mode "members with approval":** a member taps an item to request it, and an officer approves or declines. Approved items go to that member's mailbox.
  - **Ledger:** records deposits, withdrawals and coins in and out, with who approved each.
  - Food in clan storage keeps its freshness.

### Persistence
- **Single-player save:** animal ages and breeding, freshness of every stack, hives, towers, and trader stock and sales.
- **Server:** listings, mailboxes, market history, transaction ids, clan treasury, ledger and requests, world farm logs, and storage freshness with its time stamps.

### Not done / limits (Parts 23 + 24)
- **Coins are not fully server-owned.** Like inventories, the coin balance lives in the client save, and the server learns it from profile syncs. The server never trusts a number sent with a market or treasury request. It only uses its own record, deducts purchases from it and adds mailbox claims to it. But a modified client could report a higher balance in a profile sync. Making coins truly authoritative would mean moving the whole save to the server.
- **Listings from the bag** are removed by the client after the server confirms, the same rule as clan donations. Listing from a world storage is fully server-side.
- **Not added:** butchering farm animals for meat, crop diseases and pests, and real-money trading. Animal breeding has no genetics.
- **NPC merchants** do not trade with each other. The marketplace is player-to-player only.

## Part 22: vehicles, boats, driving physics and transport

Part 22 extends the Part 5 vehicle system (`VehicleManager`, `game.vehicles`) instead of replacing it. Every Part 5 vehicle, save and multiplayer rule still works.

Files:
- Shared rules (client and server): `js/data/vehicledata.js`.
- Models: `js/models/models22.js`.
- NPC drivers: `js/managers/TransportManager.js` (`game.transport`).
- Changes to `VehicleManager.js`, `VehicleUI.js`, `character.js` (riding poses), `InventoryManager.js` (weight limits), `BuildingManager.js` (garage walls, fuel drum), `MapUI.js`, `TouchControls.js`, `PlayerCamera.js`, `MultiplayerManager.js`, settings data and the "Part 22" parts of `server/server.js`.

### Vehicles
| Vehicle | Type | Purpose | Where |
|---|---|---|---|
| Abandoned Sedan | small car | fast on firm ground, poor on sand | Desert |
| Old Jeep, Off-road Buggy | off-road | keep speed on sand, snow and slopes | Desert, Jungle, Forgotten, Snow |
| Pickup Truck | pickup | 450 kg cargo bed, 1 passenger | Desert, Forgotten |
| Utility Vehicle | utility | nimble, tough, 260 kg | Mountain, Snow |
| Supply Truck | utility truck | 900 kg, slow | Mountain, Danger |
| Dirt Motorcycle | motorcycle | fastest on land, leans in turns, 40 kg | Desert, Jungle, Danger |
| Bicycle | bicycle | no fuel: pedalling uses stamina | crafted (workbench) |
| Motor Boat, Fishing Boat | boats | cross to other islands; the fishing boat holds 600 kg and 3 passengers | every dock; fishing boat in Jungle and Danger |
| Wooden Canoe | boat | no fuel: paddling uses stamina; coast only | crafted (workbench) |

Each vehicle has its own model, colour, top speed, acceleration, turning, suspension, off-road grip, fuel tank, storage slots and weight limit, and number of passenger seats.

### Driving
- **Controls:** accelerate, brake, reverse, steering, handbrake, engine key, horn (a bell on a bicycle), look behind.
- **Getting in and out** is animated: you step to the seat, sit down, and climb out again. You can't get out at speed.
- **Riding poses:** driving with your hands on the wheel (which turn as you steer), leaning over a motorcycle, pedalling, paddling, sitting as a passenger, kneeling to repair.
- **Suspension:** each vehicle's body sits on springs. It bounces on bumps, dives when braking, squats when accelerating and rolls in turns. Two-wheelers lean into turns.
- **Jumps:** cresting a slope fast can launch you. Vehicles fall under gravity, and a hard landing damages the tires and body.
- **Terrain:**
  - loose sand, snow, wet ground (Part 16 weather), steep and rough ground and shallow water slow a vehicle;
  - off-road vehicles mind this much less than the sedan;
  - very steep slopes still stop you, land vehicles can't drive into deep water, and boats run aground in the shallows.
- **Load:** a heavy load slows acceleration by up to 35 % and lowers top speed a little.
- **Collisions** with trees, rocks, buildings, other vehicles and NPC vehicles stop you and damage the body, engine and front tires.
- **Camera:** a chase camera that follows the suspension slightly (can be turned off), a speed field of view (Part 13), and look-behind.

### Boats
- **Floating:** boats float on the same waves the water shader draws. They sample the waves at bow, stern and both sides, so they pitch and roll with them. Stronger wind gives bigger waves. The bow lifts with speed and boats roll in turns.
- **Boarding:** board and leave from the pier or the shore. Island crossings (Part 5 dock travel) now accept the fishing boat too.
- **Canoes** are for the coast only.

### Fuel
- **Engine:** the engine status shows on the HUD (running, off or stalled). The engine key turns it on and off. Starting it uses a little battery, and it can start by itself when you get in (setting).
- **Fuel use:** an idling engine burns about 12 % of the full-throttle rate. An engine below 25 % condition can stall when you accelerate.
- **Low-fuel warnings** at 20 % and 10 % (toast, sound and a blinking gauge). Running out stops the engine.
- **Fuel cans:**
  - refuelling with a Fuel Can (+20 L) gives back an Empty Fuel Can;
  - "Fill up" uses as many cans as fit;
  - siphoning moves 20 L from the tank into an empty can;
  - empty cans are refilled with bio-fuel at a campfire.
  Fuel is never created or lost by these steps.
- **Fuel Drum** (Build menu, 200 L): pour cans in, fill empty cans, and refuel vehicles parked within 8 m.

### Damage and repair
- **Condition:** body (or hull or frame), engine, battery, and each tire separately.
- **Tires** wear with distance: faster off-road, with the handbrake and with hard braking. A tire at 0 % is flat: the vehicle is slower and pulls to that side.
- **Repairs:**
  - repairs take time: you kneel and work, with sounds and a progress bar;
  - they use the same real items as Part 5, plus the new Tire Patch Kit;
  - in a garage no hammer is needed and repairs take half the time.
- **Vehicle menu:** Overview, Repair, Fuel, Storage and Customize tabs.

### Storage
- **Limits:** every vehicle has slots and a weight limit (kg), shown in the menu and the storage window.
- **Overloading** is refused everywhere: adding items, drag and drop, and quick transfer. In shared worlds the server checks the weight too.

### Customization (appearance only)
- **Paint:** 12 paint colours, each paint job costs a Paint Can (berries, fiber and a bottle).
- **Decorations:** roof rack, bull bar, spot lights, flag, racing stripes and shell garland outside; woven seat covers and a dashboard charm inside. Each costs island materials and only fits vehicles it suits.
- **Part 14 paint jobs** still work.
- **No pay-to-win:** nothing is bought with real money and nothing changes speed, load or toughness.

### Ownership and garages
- **Owning a vehicle:**
  - restoring a vehicle makes it yours;
  - a restored vehicle without an owner can be claimed;
  - bicycles and canoes belong to whoever sets them up.
- **Owner controls:** the owner can lock a vehicle to owner-only (nobody else can drive, open or change it) or give up ownership.
- **Vehicle Garage** (Build menu, Structures): a 6×7 m bay with an open front for 2 land vehicles.
  - Store a vehicle: it is hidden, safe and can't be driven.
  - Take it out into the bay.
  - Garages appear on the map.
- **My Vehicles** (F3, the pause menu or the garage) lists every vehicle you own on every island, with condition, fuel and location. Track sets the GPS, and crosses islands through the dock.
- **Bicycles and canoes:** use the item to set one up beside you (a canoe on the water). "Pack up" returns the item. You can have 3 set up at once, and their storage must be empty to pack them.

### NPC transport
- **Supply runs:** on every island one camp NPC (Rosa on the Desert Island, Koa, Rusty or Jonas elsewhere) makes supply runs in their own utility vehicle or pickup.
- **Work comes first:** an NPC you have given a job (Part 19) stays at the camp, and comes straight back if they were out. They leave the camp at set hours, drive a route planned over the terrain, park at the depot and unload, drive back and park at the camp.
- **Route planning:** A* on a 6 m grid avoids water, steep ground, trees, rocks and buildings, then the path is shortened by line of sight.
- **While they are out,** their camp figure is hidden and a seated copy drives.
- **Near you,** the vehicle really drives the path, brakes and honks for anyone in the way, and catches up afterwards.
- **Far away,** it follows the clock once a second.
- **Same everywhere:** it is driven by the in-game clock, so it is the same for everyone and nothing is sent over the network. It is look-only (not enterable or ownable) and its route is drawn on the map.

### Map
- **Markers:**
  - your vehicles (highlighted) and the one you are in;
  - other found vehicles, boats and canoes;
  - garages (with how many vehicles are stored) and fuel drums (litres);
  - NPC vehicles.
- **Routes:** NPC routes are drawn as dotted lines.
- **World view:** shows which islands your boats are at.

### Controls
- **PC** (all rebindable):
  - W / S: accelerate, brake and reverse;
  - A / D: steer;
  - Space: handbrake;
  - R: engine;
  - H: horn;
  - C: look behind;
  - E: get in or out;
  - Q: vehicle menu;
  - F3: My Vehicles.
- **Controller:** RT accelerates, as before.
- **Android:** while driving, the walking buttons give way to Gas, Brake / Reverse, Handbrake, Engine and Horn, and ✋ gets you out.
  - Steer with the joystick, or switch "Touch steering" to ◀ ▶ buttons (the joystick hides).
  - The driving HUD moves to the bottom centre, where the hotbar is when walking.
  - The default driving layout has no overlaps on 740×360, 915×412 and 1280×800 screens.
  - Driving buttons can be moved in the layout editor ("🚗 Driving buttons").

### Multiplayer
- **Synced:** vehicle position, movement and pose (as before), driver, passengers, condition (body, engine, battery, every tire), fuel, storage, paint, decorations, garage and ownership.
- **Passengers:** "Ride as passenger" takes a free seat (server-assigned). You must stand next to the vehicle, and everyone sees passengers on their seats.
- **Server checks:**
  - a client change can raise a value by one repair step at most (body +25 %, engine service +35 %, one tire);
  - fuel can't go up while driving;
  - nobody can take over or change another player's vehicle, and owner-only vehicles stay closed;
  - only the owner stores or takes out a vehicle, and garage capacity is checked;
  - vehicle storage weight is checked;
  - fuel drums only move litres;
  - deploy and pack are owner-only and capped;
  - unknown paints and decorations are dropped.

### Performance
- **Driving physics** is a handful of ground samples per frame; parked land vehicles cost nothing.
- **Idle boats** near you float every frame; far ones update 4 times a second.
- **Other players' vehicles** further than 140 m update 5 times a second.
- **NPC transport** plans its route once when the island loads (a few ms) and updates far vehicles once a second.
- **Models** are cached per type and colour; decorations are small shared meshes.

### Not done / limits (Part 22)
- **Island crossings in shared worlds** are still pending (as in Part 5): boats move and carry passengers within the shared island.
- **Item use in shared worlds:** the server can't see client inventories, so the items spent on repairs, fuel cans, paint and setting up a bicycle or canoe are used on the client. The server limits what a change can do (one repair step, fuel only moved, deploys capped), but doesn't check that the item existed.
- **No real rigid-body physics:** vehicles don't flip or tumble and don't push each other.
- **Not added:** headlights, doors that open, gears / manual transmission, towing and trailers, and aircraft.
- **NPC drivers:** one driver per island. NPC vehicles don't carry real goods into the camp storage.
- **Boats in garages:** boats moor at docks; there is no boathouse.

## Part 21: combat and fighting

Part 21 adds one combat system, `CombatManager` (`game.combat`), on top of the existing fights:
- wildlife and island enemies (Part 6);
- raids, guards and raid PvP (Part 17);
- clan wars and their AI fighters (Part 18);
- camp NPCs (Part 19), which are still never harmed.

Nothing was rebuilt. The characters use the same rig, with new poses.

Files:
- Rules shared by client and server: `js/data/combatdata.js`.
- Manager: `js/managers/CombatManager.js`.
- HUD and window: `js/ui/CombatUI.js` (open with F2, the pause menu or "⚔ COMBAT & SPARRING").
- Models: `js/models/models21.js`.
- Changes to `character.js`, `PlayerController.js`, `WildlifeManager.js`, `DefenseManager.js`, `TerritoryManager.js`, `MultiplayerManager.js`, `TouchControls.js`, settings data and the "Part 21" block in `server/server.js`.

### Fighting
- **Light attacks** form a combo of up to 3 hits:
  - unarmed: jab → cross → hook;
  - weapons: slash → back-slash → slash;
  - staff: thrusts.
- **Heavy attack:** hold attack, or use its own key / button. Unarmed it is a heavy punch; with a weapon it is an overhead swing.
- **Every move has:** a wind-up (the hit lands after it), a hit moment, recovery, a cooldown and a stamina cost (light 6–8, heavy 18).
- **Damage** follows the weapon table:
  - fists 6;
  - club 16;
  - axe 24;
  - staff 12 with 2.9 m reach;
  - other tools keep their Part 6 values;
  - + attack stat;
  - × move (combo 1.0 / 1.1 / 1.35, heavy 2.0).
- **Hit detection:** the nearest target in a ~65° cone within the weapon's reach. With "Turn toward the target" on, you turn slightly toward it.
- **A miss** plays a whiff sound and resets the combo.
- **Block** (hold or toggle):
  - stops 70 % of a hit from the front, 85 % with a wooden shield (which wears down);
  - costs stamina per blocked damage;
  - you move at 55 % speed and cannot sprint;
  - an empty guard breaks: 50 % of the hit gets through and you stagger.
- **Dodge:** a 3.2 m dash in the stick or key direction (left, right or back), 0.34 s of invulnerability, 18 stamina, 0.7 s cooldown.
- **Stagger:** caused by a heavy hit, a broken guard or 3 hits within 2.5 s. You briefly cannot move or act, then recover.
- **Stamina** does not refill for 0.6 s after an attack or dodge, or while guarding.
- **Animations:**
  - guard stance and stance walk (strafing toward where you look);
  - jab, cross, hook, heavy punch, slash, overhead, thrust;
  - block (fists, weapon or shield);
  - dodge left / right / back;
  - hit flinch, stagger, recovery, victory, defeat (kneeling).
  All blend from the previous pose, keep the feet on the ground and match the facial expressions.

### Enemies
- **Telegraphed attacks:** wildlife predators, island enemies, raiders and clan-war AI fighters wind up before they hit. The creature glows warm and the fighter raises the weapon. Step away and it misses; block or dodge it.
- **Island enemies and raiders block** light hits they see coming. The chance follows the world difficulty: easy 10 %, normal 20 %, hard 30 %.
- **Heavy hits and 3 quick hits stagger** any enemy, and staggered enemies do nothing.
- **Clan-war AI** wind-ups and hits are decided on the server, including your block or dodge.
- **Encounters end** the way they did before: raids end, the wildlife leash pulls creatures back, matches end.
- **Accessibility:** "Longer enemy warnings" makes wind-ups 50 % longer.

### Equipment
New items:
- **Workbench:** training club, bamboo staff, wooden shield (accessory slot, shown on the left arm, +15 % block).
- **Hand crafting:** hand wraps (+2 attack).

All of them wear out.

The weapon switch key (U) or button cycles fists → each combat-capable tool in your bag → fists. Held weapons are drawn in the hand, closed fingers included. Switching never duplicates items.

### Sparring (PvP, team and clan)
- In a shared world you can challenge a player, from F2 or the pause menu:
  - **Duel:** 1 v 1.
  - **Team bout:** your Part 7 team against theirs.
  - **Clan bout:** the members of both clans who are present.
- The challenged player accepts, then a 3 s countdown starts. A match lasts 3 minutes. Each fighter has 100 match health on the server; this is not real health, so nobody is hurt.
- **The server decides every hit:**
  - the move must exist, respect its cooldown and be paid with combat stamina the server tracks;
  - damage comes from the move, the weapon the server sees you holding (a non-tool counts as fists) and your validated gear (the damage number a client sends is ignored);
  - reach and facing come from the server's positions;
  - the target's block (announced with `cb_act`) and dodge window are applied.
- **How a match ends:** knockout, or when time runs out the side with more health left wins. Leaving the world, or staying disconnected for more than 25 s, counts as out. Reconnecting in time resumes the match.
- **Rewards:**
  - Win 60 XP, loss 20, draw 30.
  - Rewards are recorded by the server and claimed once per player.
  - Matches under 15 s or with fewer than 3 hits give no XP.
  - At most 6 rewarded matches a day, and 2 a day against the same opponents.
  - Clan bout wins give the clan 10 clan XP and are announced to the clan.
- **The same checks now apply to:**
  - raid PvP hits, clan-war player hits and hits on clan-war AI;
  - hits on wildlife and raiders from guests: when a move is sent, the server computes the damage.

### What other players see
- **Name tags show:**
  - the clan tag;
  - match side colour (green for your side, red for the other);
  - a health bar during fights;
  - 🛡 while someone guards.
- **Health and stamina** are sent with the movement state. The server limits sudden heals in what others see.
- **The scoreboard** shows both sides, clan tags, match health, the countdown and the timer.

### Controls
- **PC** (all rebindable, no conflicts):
  - left click: light attack; hold left click: heavy (or P);
  - right click or R: block;
  - X + direction: dodge;
  - U: switch weapon;
  - F2: combat window.
- **Controller:**
  - RT: attack (hold for heavy);
  - LT: block;
  - B: dodge while fighting.
- **Android / touch:**
  - the attack button gives a light attack;
  - new buttons: Heavy, Block (hold), Dodge (with the stick for direction), Weapon.
  - They show while you fight or hold a club or staff ("Touch combat buttons": auto / always / off).
  - They can sit on the right or the left ("Combat button side"); the left layout sits next to the joystick.
  - The default layouts do not overlap the joystick, the other buttons or the HUD on 740×360, 915×412 and 1280×800 screens.
  - Buttons can still be dragged in Button positions.

### Settings and the account
- **New Combat section:**
  - touch combat buttons and their side;
  - hold attack for heavy;
  - turn toward the target;
  - combat effects (full / subtle / off);
  - damage numbers;
  - combat sound volume (its own audio bus inside sound effects);
  - enemy health bars.
- **New Accessibility options:** Toggle block and Longer enemy warnings.
- **Saved to your account:** controls, key bindings, button positions, camera, gameplay, accessibility, audio and combat settings. Each value is checked against the settings schema on the server. Graphics and performance stay per device. The newer copy wins when you sign in on another device.

### Missions and progression
- **New stats:** blocks, dodges, combos, attacks, punches and weapon hits landed, spar wins / losses / draws.
- **5 Combat achievements:** Steady Guard, Light Feet, One-Two-Three, First Bout, Ring Veteran (title "Champion").
- **2 daily tasks:** block, dodge.
- **2 missions:** Hold the Line, Friendly Fight.
- Defeating enemies and raiders still gives combat XP as before.

### Not done / limits (Part 21)
- **Survival health in raid and clan-war PvP** is still applied by each client. The server now decides the hit, the block and the dodge, and caps armour, but it does not keep everyone's survival health; it only keeps match health in sparring. Server-held survival health is pending.
- **Item ownership:** the server cannot see client-held inventories. It checks that the held item is a real weapon id, and that worn gear ids fit their slots.
- **Inventory updates when crafting, equipping or switching** stay on the client in shared worlds, as in earlier parts. The server checks hits, rewards and the match.
- **Mechanics not added:**
  - no ranged weapons, lock-on targeting or parry / counter timing;
  - AI does not dodge; it blocks, retreats when hurt and staggers;
  - no blood, wounds or knockback physics, by design.
- **Team bouts** need Part 7 teams. Mixed custom teams are not supported.

## Part 20: character detail, animation, customization, clothing and equipment

Part 20 builds on the existing character (`CharacterModel`), Part 8 gear and clothing, Part 14 cosmetics and the inventory. Nothing was rebuilt:
- The four survivors keep their approved data, skeleton, proportions and colours.
- Their default look is unchanged apart from added detail.

Files:
- Data: `js/data/appearancedata.js` (also loaded by the server).
- Manager: `js/managers/AppearanceManager.js` (`game.appearance`).
- UI: `js/ui/AppearanceUI.js` (pause menu → 🪞 APPEARANCE, or Inventory → Wardrobe → "Appearance & customization").
- Item icons: `js/models/models20.js`.
- Changes to `character.js`, `PlayerController.js`, `MultiplayerManager.js` and the "Part 20" lines in `server/server.js`.

### Character detail (same design)
- Eyes have whites, coloured irises and pupils.
- Separate eyelids, brows and a two-part mouth drive the facial expressions.
- The head has ears, nostrils and optional stubble.
- Hands have a palm, a thumb and a finger group that curls to grip a held tool. Mittens are a single block.
- Shoes have soles. Boots, snow boots, rain boots and sandals each have their own shape.
- Worn clothing is drawn as its real garment: vest, sweater, raincoat (with coat skirt), fur parka (fur trim), survival jacket, poncho and plate armour. Pants can be cargo or survival trousers. Hats include a sou'wester and a fur hat.
- Coat skirts hang from each thigh, so they move with the legs instead of clipping.
- Worn body clothing is hidden under a cosmetic jacket (cosmetics are shown over gear, as in Part 14).

### Animations
All poses blend from the previous one, so there is no snapping.
- **Movement:**
  - walk, run and a new sprint;
  - climb on stairs and slopes, and wade in shallow or flood water;
  - tired walk, crouch, jump.
- **Actions:**
  - chop (trees), mine (rocks), pick (bushes, plants, pickups, harvest), hoe, plant and water (farm);
  - scoop water at springs, drink and eat;
  - craft (while the crafting queue runs), push a door, reach into storage;
  - sit on chairs, and lie in a bed or bedroll with the head on the pillow;
  - existing gather and build.
- **Status (non-graphic):**
  - out of breath (hands on knees) when exhausted, which also makes you a little slower until stamina recovers;
  - tired idle and tired walk when exhausted, hungry or thirsty;
  - shivering and arms wrapped around the body when cold;
  - wiping the brow when hot;
  - hands on the pack straps under a heavy load.
- Two-handed actions close both hands. Held tools hang from the right hand.

### Facial expressions
- Expressions: neutral, happy, sad, surprised, tired, confused, talking, plus closed eyes while sleeping. Everyone blinks.
- **Player:**
  - tired when exhausted;
  - sad when starving, dehydrated, badly hurt or cold;
  - surprised when hit;
  - happy after a level-up, a finished quest or eating;
  - talking while you pick a line in a conversation.
- **NPCs:**
  - talk with speech bubbles and dialogue lines (after you speak);
  - look tired when worn out and sad when hungry or unsafe;
  - startle when cowering, smile when greeting.
- Other players see your expression.

### Customization (🪞 APPEARANCE)
- Free options that only change the look:
  - the four original hairstyles;
  - natural hair colours;
  - eye colour, brows and stubble;
  - "hide worn clothing" (the clothing keeps protecting you).
- Owned Part 14 cosmetics (hair styles, dyes, face items, glasses) can be worn from the same window. A free choice takes off a cosmetic that covers it.
- The Clothing tab shows each slot with its item and stats, lets you wear or take off pieces, and shows rain, cold and heat protection plus terrain effects.
- **Restore original appearance** returns the survivor's own hair, colours and face and takes off cosmetic overlays. Cosmetics stay in your collection.
- Skin tone and body are part of the approved identity and are not editable.
- The live preview offers body or face view, rotation and an expression preview. The window works with mouse and touch, with a stacked layout on phones.

### Clothing, weather and terrain
- New craftable pieces at the workbench:
  - **Tailor:** rain jacket, sou'wester hat, rain boots, fur parka, fur hat, wool mittens.
  - **Hunter:** survival jacket, survival trousers.
- Each piece is balanced toward one kind of weather. For example, the parka is warmest but slightly slower. Stats use the existing Part 8 rules and caps (armour 60 %, rain 90 %).
- Footwear matters on terrain. Without the right footwear you are slower:
  - water and mud: 15 % / 10 % slower without rain boots;
  - snow cover: 10 % slower without snow boots;
  - steep climbs: 10 % slower without hiking boots.
  The HUD shows the current terrain effect.
- Cosmetics and appearance choices never change stats.

### Multiplayer, server and saving
- **What others see:** the movement state carries the appearance code, worn gear, held tool, animation, expression, status flags and, while you are lying down, a bed position. Changes show within about 0.1–1 s.
- **What the server checks:**
  - the appearance code against the option lists;
  - expressions, status flags and animations against whitelists;
  - the bed position (within 3 m of you);
  - gear item ids against their slots.
- **PvP:** the server sends the armour of the gear it saw you wearing, and the client never applies more than that.
- **Saving:**
  - Your look is saved in the profile and sent to the server, where it is validated and the newest copy wins.
  - Signing in on another device restores it.
  - Reconnecting restores it for everyone.

### Performance (PC and Android)
- **Level of detail by camera distance:**
  - under 16 m: full detail (face, fingers);
  - 16–45 m: no face or finger updates, animation at half rate;
  - beyond 45 m: face and finger parts hidden, animation at quarter rate.
- Applies to NPCs, other players, guards, raiders and territory participants.
- Cost per character near the camera: 6 extra small draw parts (fingers, brows, mouth). The update cost stays tiny (20 characters well under 0.1 ms per frame in tests).

### Not done / limits (Part 20)
- **Art style:** the look is still the low-poly block style. Hands have a finger group, not jointed fingers. There is no photo-real skin, cloth simulation or skinned mesh.
- **Swimming:** deep water still blocks the player as before. Only wading is animated.
- **Player fishing:** there is no player fishing mechanic, so only NPC fishers have a fishing animation.
- **Climbing:** only stairs and slopes. There are no ladders or wall climbing.
- **Carrying:** shown as heavy-load posture. There is no "carry an object in your arms" mechanic.
- **Expressions:** shown on the procedural face. There is no lip-sync to audio (the game has no voice lines).

## Part 19: NPC life, daily routines, work, social life and memory

Part 19 extends the camp NPCs of earlier parts (same characters, friendship, shops, services and quests) rather than adding a second NPC system:
- Data: `js/data/npcdata.js` (shared with the server).
- Logic: `js/managers/NPCLifeManager.js` (`game.npcLife`), wired into `NPCManager`.
- Models: `js/models/models19.js` (cabin, market awning, fishing rod).
- Animations: new NPC-only animations in `js/models/character.js`.
- UI: additions in `NpcUI.js` and a camp window (dialogue → "Show me the whole camp", or pause menu → 👥 CAMP & SETTLERS).
- Server: the "Part 19" block in `server/server.js`.

### People and professions
- Four settlers join the camp on every island: Hana (wood collector), Dario (guard), Sefa (clan worker) and Milo (stone collector).
- Every NPC has a profession: farmer, builder, wood collector, stone collector, cook, merchant, guard, repair worker, fisher, clan worker. Earlier NPCs that don't produce goods are scout, guide, herbalist or archivist.
- **Appearance:** NPCs use the same procedural character model as the player, with per-NPC skin tone and hair style. They wear climate clothing per island (straw hats on Desert, coats, beanies and gloves on Snow, and so on).
- **Animations:** sit, eat, sleep (lying in bed), talk, fish, stir, water, carry, guard alert and cower, plus the existing walk, run, gather, build, wave and emotes.
- The player character is unchanged: these are new animation names, and the skin override is NPC-only.

### Village, homes and furniture
- Five cabins are placed on flat, free ground around the camp. Each has two beds, a table with two chairs, a chest and a rug.
- **Cabins:** the walls block the player, the floor is walkable, and the front is open.
- **Who lives where:** ten NPCs have their own cabin bed. The others sleep in the earlier camp shelters.
- **Camp facilities:** a kitchen pot at the fire, a pantry, a prep table and a market awning over the trading table.
- **Using furniture:** NPCs sleep in their beds with the head on the pillow, eat at their table or on the fire logs, and leave or enter through the cabin door. They walk around other cabins on simple waypoint paths.

### Daily routine
- **Day shift:** sleep → wake (stretch) → breakfast → work → lunch → work → market → social → dinner → rest → sleep. Each NPC's schedule is shifted by up to ±45 minutes.
- **Guards:** work nights (patrol from about 19:30 to 07:00) and sleep during the day.
- The routine follows the game clock (Part 2) and the weather (Part 16):
  - rain, storms and ash send outdoor workers home to shelter;
  - snow makes idle NPCs shiver;
  - people carry torches at night.

### Needs (lightweight)
- Hunger, energy, rest and safety are updated once per second from the game clock, not every frame. NPCs also have a work status.
- **Hungry:** they eat from the camp pantry. If it's empty, there's a food shortage: they complain and the cook has nothing to cook.
- **Tired:** they rest; when they're too sleepy they nap.
- **Unsafe** (raid, predator, storm): they take cover at home.
- **Pantry:** starts with some food and holds at most 40 items. It is filled by fishers, cooks and food you donate ("Give … to the camp pantry").

### Real work, with real limits
Workers only produce after you ask them to "Work for me" while standing next to one of your storages. Everything goes into that storage (no new inventories), and each profession has a daily cap.

| Profession | What it does | Daily cap |
|---|---|---|
| Wood collector | Chops **real** trees near the storage and carries the wood there | 18 |
| Stone collector | Breaks **real** rocks near the storage and carries the stone there | 18 |
| Herbalist | Picks **real** herb patches | 8 |
| Fisher | Fishes at the nearest shore; the catch goes to the pantry first, then the storage | 6 |
| Cook | Cooks raw food from the pantry or storage at the camp kitchen | 8 |
| Farmer | Harvests ripe crops into the storage, waters dry plots, and replants with seeds from the storage (existing `Farm.apply` rules) | 12 harvests |
| Repair worker | Repairs damaged structures, paying the normal repair cost from the storage | 4 |
| Builder | Finishes your unfinished constructions (materials were paid at placement), otherwise repairs | 4 repairs |
| Guard | Patrols the camp and drives predators off (they flee; nothing graphic) | — |
| Merchant | Keeps the market stall open | — |

- **Shared resources:** used trees and rocks regrow on their normal timers, and two NPCs never work the same node.
- **Blocked work:** a full storage blocks the delivery and the NPC keeps what it carries, so nothing is lost.
- **Interrupted work:** a job interrupted by a raid or storm returns what it took. For example, a cook gives the raw fish back to the pantry.

### Social life
- **NPC-to-NPC talk:** NPCs talk to each other in pairs, facing each other with alternating lines. Topics depend on the situation: weather, work, food, safety, clan news and what people think of you.
- **Other players:** in shared worlds NPCs greet players by name and recognise your clan mates (guards salute them). Merchants call out to passers-by.
- **New dialogue choices:** "How's work?" (profession, status, today's output), "Any news around camp?" (raids, animals, pantry, damage, weather, clan news, reputation), "Do you need help with anything?", "Work for me" / "You can stop working for me", give food to the pantry, and show the whole camp.
- The dialogue header shows profession, current activity, needs bars, attitude, work today and the assigned storage.
- All dialogue is original.

### Memory and reputation (verified events only)
- NPCs remember trades, help (gifts, pantry donations), finished requests, refused (abandoned) requests and being hit. They keep counters plus the last 8 notable events, nothing personal.
- **Swinging at an NPC** does no damage but costs friendship. Nearby guards object.
- **Attitude** (friendly / neutral / wary) and a camp reputation come from friendship plus those memories.
- **Wary NPCs** won't give you requests or work for you.
- Greetings and "Any news?" mention what they remember.

### NPC requests (missions)
- Requests run on the existing quest engine: journal, tracking, rewards ledger, achievements stats (`npc_requests`).
- **Kinds:** collect resources, deliver food, repair structures, farm, explore a place, and help another NPC (deliver to them).
- **Only possible requests are offered:** items must be obtainable on the island, a repair job needs damaged buildings, a farm job needs farm plots, and an exploration target must be undiscovered.
- **No duplicates:** one request per NPC and no two open requests for the same item or place, with at most 3 open in the camp.
- **Lifecycle:** requests expire after 3 days. A finished request never reopens; the NPC celebrates and remembers it.

### Merchants and trading
- Buy/sell with confirmation, stock, prices and inventory updates (existing). Part 19 adds a trade history in the trade window.
- **In shared worlds every trade goes through the server (`npc_trade`):**
  - the server checks the trader, the item, the shared world stock (restocked daily, other players see changes) and the price;
  - buying needs the coin balance the server knows;
  - the server keeps a trade history (`npc_trades`).
- Friendship discounts apply only in single-player.

### Shared worlds (server-checked work)
- **Collectors:** they finish a **real** resource node through `npc_work`. The server marks it used for everyone (so it can't be harvested twice), adds the yield to a world storage you may use, and enforces the daily cap per player per NPC.
- **Fishers:** use the same check.
- **Clan worker (`npc_haul`):** moves up to 10 items at a time, 40 a day, from a world storage into your clan storage. The delivery is logged in the clan activity.
- **Simulation:** NPCs are simulated by each client. Their positions and routines are not synchronised between players (see pending).

### Performance
- **Update tiers:** the nearest 8 NPCs run full AI every frame (5 on touch devices). Others update 5×/s. Far NPCs update once per second without animation, and very far ones are hidden and worked in coarse steps.
- Needs, reactions and damage checks run at 1 Hz or slower. Conversations are capped at 2 at once.
- **Measured:** NPC logic costs about 0.1 ms per frame for 13 NPCs (headless test machine).

### Not done / limits (honest)
- **Look:** NPCs use the game's stylized procedural characters. Photo-realistic faces, hands and feet would need a new art pipeline (pending).
- **Shared-world simulation:** NPC positions, routines and conversations are simulated per client and not synchronised. Only trades, collecting, fishing and clan hauling go through the server.
- **Shared-world work:** farming, cooking from storage, repairs and construction help by NPCs are single-player only for now. In shared worlds those NPCs say so.
- **Coins:** the coin balance itself is client-held (Part 14 design). The server checks against the last synced balance and adjusts its own copy on each trade.
- **Pathfinding:** waypoints around cabins only. NPCs can still clip through trees, rocks and player buildings on long walks.
- **Not wired to custom furniture:** player-built furniture is not used by NPCs; they use the village furniture.

## Part 18: clan territory, zones, territory events and clan wars

The rules live in `js/data/territorydata.js`, which the game and the server share. Client code: `TerritoryManager.js` (`game.territory`), the Clan Territory & Wars window and event HUD in `TerritoryUI.js` (**Y**, lobby → 🗺 TERRITORY, pause menu, or Clan → 🗺 TERRITORY), and the capture-point model in `js/models/models18.js`. The server block is "Part 18" in `server/server.js`.

Part 18 builds on what already exists and adds no second clan, inventory or mission system:
- the existing clans (Part 4/11) with their leader, officer and member roles;
- clan storage, used for supplies, facility costs and production;
- the shared-world rooms and server, with their speed-validated positions;
- the existing combat swing and knock-outs (Part 17), and XP, coins and cosmetics (Parts 12/14).

**The server is the only authority** for ownership, events, AI participants, hits, scores and rewards. The client shows what the server sends and sends requests the server checks.

### Islands, zones and the territory map
- Each of the six public islands has **7 zones**: a central *mountain* zone plus six 60° sectors (*beach, forest, resource-rich area, abandoned buildings, market & settlement, special mission site*). That makes 42 zones.
- Each zone has its own resources, a capture point and a history. Its exploration locations are the real places on that island that fall inside the sector.
- Zone geometry is pure maths and the island shape exactly matches the terrain (tested). So the server can tell where a player stands, and every capture point sits on dry land.
- **Home island:** each clan's home island is its clan base world. It is private, always protected, and can never be contested.
- **Map:**
  - Zones are drawn in the clan colour for owned zones, red for enemy, grey for neutral and orange-hatched for contested.
  - It also shows capture points, live events (⚑ ⚔ 🏴), facility icons and owner tags.
  - Tap or click a zone for its owner, status, resources, protection timers, facilities, places, history and the actions your role allows.
  - The window works with mouse and touch, and stacks vertically on phones.
- The in-game island map (M) also shows zone borders, owner tags and the capture point while you are in an event.

### Ownership rules
- **Neutral zones:**
  - The leader can only start a *territory control mission*, with supplies taken from clan storage.
  - Ownership changes only when the server sees the objectives completed: all AI defenders knocked out (server HP), then the capture point held for the required time with no defender on it.
- **Another clan's zone:**
  - Becomes contested only through a clan war that their leader accepts, or after an AI raid overruns it (it becomes *weakened*).
  - Winning the war moves **control of the zone**, nothing else.
- Houses, shops, markets, personal bases, structures, player storage and progress are **never** transferred or deleted. Territory ownership is separate from storage loot, and the Part 17 loot rules are unchanged.
- **Expansion slots:** 2 + ⌊clan level / 2⌋, up to 7.
- **Protection:** zones are shielded for 12 h after a fight and after a claim.

### Clan wars
- **Declaring:**
  - Only the leader can declare, and only on another clan's unprotected zone. This sends an **invitation**, not an attack.
  - The other leader **accepts or rejects**. Invitations expire after 60 min, and the attacker can withdraw one.
  - There is no duplicate war on a zone and only one war per clan at a time, with a 60-minute cooldown between declarations.
- **Fair matchmaking:**
  - Clan levels may differ by at most 4.
  - Up to 20 participants. The smaller side is topped up with up to 6 **AI participants**.
  - Everyone fights with a fresh event character, so all start equal.
- **Start, end and score:**
  - The war starts after a warm-up.
  - 1 point per second for holding the capture point alone, +5 per knock-out.
  - First to 300 points, or the higher score after 10 min. A tie is a draw.
- The WARS tab shows invitations, open wars and war history with results and scores.

### Real players, AI participants and reconnection
- Joining an event puts you in a shared event world on the zone's island, at your side's entry point, with the GPS set to the capture point and a HUD showing objectives, timer and scores.
- Only members of the participating clans can join.
- Event worlds can't be entered through normal rooms, room codes or "join friend".
- AI participants are simulated **on the server** and always labelled **🤖 AI … · computer-controlled**. They are listed apart from players in every list and are never shown as players.
- Hits on AI and on enemy players are checked for distance, rate and damage. Hits on your own clan are refused.
- Participation time comes from real position updates. A dropped connection resumes in the same event (grace period), and leaving and re-joining keeps your participation.

### AI raids on owned zones (Part 17 integration)
- An owned zone can get an AI raid **only while one of its clan members is online**: first raid after 6 h, then about every 20 h.
- Members are warned and can join the defense.
- If the raiders hold the capture point, the zone becomes **weakened** for 24 h: no production and contested, but the owner does not change.
- If the members defend it, they get rewards and the Warden badge.
- Part 17 base raids, guards, defenses, locks and loot rules are unchanged (regression-tested).

### Facilities and resources
- The leader builds up to 2 facilities per zone, paid from clan storage:
  - collection area (the zone's resources each cycle);
  - storage facility (+6 clan storage slots, up to +12);
  - crafting station (members craft 15 % faster);
  - farming area (wheat, carrots, potatoes);
  - repair station (a repair kit every second cycle);
  - exploration point (reveals the zone's places on members' maps).
- Production runs **on the server** into clan storage, with no new inventory. It runs every 60 min, at most 8 cycles per zone per day, never for weakened zones, and is skipped if storage is full.
- Extra storage slots are only removed while empty, so items are never deleted.
- Facilities belong to the zone, so the next owner of the zone takes them over.

### Rewards
- Rewards are given only for **verified participation** (time inside the active event, measured by the server). Each player's reward is recorded once and claimed once. A second claim is refused, and players who did not take part get nothing.
- What you can earn:
  - XP and coins;
  - clan reputation (+ clan XP);
  - a one-time share of the zone's resources into the winner's clan storage;
  - **territory badges:** Pioneer, War Banner, Warden and Archipelago.
- Badges unlock three cosmetics (Pioneer Jacket, War Banner Cape, Warden's Helm). The server only accepts them with the matching badge, and they can't be bought.
- No pay-to-win and no unlimited resources.

### Persistence
- Zones, owners, facilities, production counters, wars, history, clan reputation and badges are stored on the server. They survive logout/login and server restarts.
- An event that was running when the server stopped is recorded as **interrupted**: no ownership change, and claim supplies are refunded.

### Not done / limits (honest)
- **Wars:** two clans per war match. Allied third clans are pending.
- **Match size:** 20 participants is the configured limit, but automated tests ran with up to 3 real players plus AI. Real 18–20-player load has not been measured.
- **AI participants:** they move in straight lines on the server, so they can walk through trees and rocks. Their height comes from the client's terrain.
- **Facilities:** they are territory records with real effects. They are not physical 3D buildings placed inside the islands' worlds.
- **Admin settings:** territory timers and limits are not yet in the admin config panel; they are set in `territorydata.js`.

## Part 17: base defense, security, guards and raids

The rules live in `js/data/defensedata.js`, which the game and the server share. The new pieces are in `js/models/models17.js`, guards and AI raids in `DefenseManager.js` (`game.defense`), and the Security window in `DefenseUI.js` (Z key).

Part 17 extends existing systems rather than duplicating them:
- the existing building system for health, upgrade levels, repair and decay;
- the existing inventory, crafting and coins;
- the existing world events (a new `raid` type);
- the existing shared-world server, which stores structures, storage and permissions.

**No raid system existed before this part. Part 17 adds it.**

**Defensive structures.** All of them use the existing health, the three upgrade levels (Basic → Reinforced ×2.5 → Advanced ×5) and repair costs, and are found in Build Mode → 🛡 Defense.
- New pieces: Stone Wall, Spiked Palisade (defensive fence), Fortified Gate (opens with E), Watchtower, Alarm Bell and Guard Post.
- The existing walls, doors, gates and fences count as defenses too.
- **Damage states:** worn pieces darken; below 35 % they lean; at 0 HP a piece collapses into rubble and **stops blocking** (a breach) until it is repaired.
- **Upgrade effects:**
  - Watchtower: detection range 30 / 45 / 60 m and +0.5 / 1 / 1.5 h of raid warning.
  - Alarm Bell: entry detection 20 / 30 / 40 m.
  - Guard Post: 2 / 4 / 6 guards.

**Storage protection.** A Storage Lock (crafted at the workbench from nails, a metal plate and rope) fits up to 3 times per container. Each lock level protects 30 % / 55 % / 80 % of **every stack** from raiders (🔒 LOCK button in the storage window).

**Security and warnings.**
- **Entry detection.** Alarm bells and watchtowers notice predators, enemy creatures, AI raiders and enemy players approaching or entering a base. You get a security alert with distance and direction, the bell rings, and that base's guards are alerted.
- **Ringing the bell** yourself rallies your guards.
- **Security window (Z):**
  - **Base:** for each base, a 0–100 rating (Unprotected / Exposed / Defended / Fortified) with walls and gates and their health, towers, alarms, detection range, extra warning, guards, locked storage, broken and weak pieces, concrete weaknesses, REPAIR ALL DEFENSES (with your materials) and GPS.
  - **Guards** and **Raids** (see the sections below).
  - **History:** raid reports.

**Guards.**
- **Recruiting:** at a guard post for 150 coins each. Each guard gets a unique name and look (character, outfit and uniform colour), health and a post.
- **Modes:** stay at post or follow me. A guard returns to its post when it has nothing to do.
- **Fighting:** guards engage hostiles inside their base (wider sight from a tower), or near you when following.
- **Health:** you can treat a guard with food. A guard is knocked down, never killed, and recovers at the post after about a game hour.
- **Management:** rename, reassign to another post, dismiss.
- **Performance:** guards more than 160 m away with nothing happening are not simulated, and models and name tags only exist within 140 m.
- **Shared worlds:** the roster lives on the server (capacity enforced there). The room host simulates the guards and shares their positions with the other players.

**AI raids** (world event ⚔ Raider Attack).
- **When they happen:**
  - only against a base worth raiding: at least 8 finished structures and 10 takeable items in storage;
  - from day 15 / 8 / 5 (easy / normal / hard);
  - at least 3 days after the last raid.
- **Admin settings:** "AI raider attacks" on/off and "AI raid size ×".
- **The raid:**
  1. A warning (1 h, plus any watchtower bonus).
  2. A band of 2–6 raiders (Scavenger, Raider Brute, Raider Lookout) walks in. Anything defensive in their way gets broken.
  3. They loot storage, then retreat.
- **Fighting back:** raiders fight you and your guards. The band gives up once beaten down to 30 %, or after 3 hours.
- **Loot that goes back:** a defeated raider's loot is returned to the storage it came from (or dropped there if the storage is full).
- **Loot that is lost:** whatever escaping raiders carry is gone.
- **Afterwards:** the report goes to History, and defending is rewarded.

**Loot rules** (identical for AI raids and players, enforced by the shared rules):
- **What can be taken:** resources, food, drinks, materials, seeds and crops, medicine, building kits and other supplies. Never tools, gear, clothing, keys, blueprints, quest or story items.
- **Lock protection:** each lock protects its share of every stack.
- **Exact quantities:** the amount taken leaves the owner's storage at once, and both sides see the new quantity.
- **Ledger:** a per-raid ledger records what was taken, from where and by whom, so nothing can be duplicated.
- **Replenishment:** stolen goods only come back through the normal game: production, gathering, respawns, or defeating the raider who carries them.

**Player raids (shared worlds, server-authoritative).**
- **Opt-in:** the world owner, or the clan leader for a clan base, switches raids on. You can only raid others if a world of yours allows raids.
- **Who can be raided:** level 5+ attackers only. Never your own, your clan's or your friends' worlds, or any world you can visit. Someone who can defend (owner, builder or clan member) must be in that world, and the world must not have a raid shield.
- **Declaring:** the raid has a 60 s warning, sent to the owner and every online clan member (notice + alert), then the attacker lands as a raider: no building, no normal storage access.
- **Breaking in:** walls, gates, doors and palisades must be broken (the server keeps their health and checks distance). Looting is only possible after a breach, within the loot rules, capped at 120 items per raid.
- **Combat:** fictional damage between the two sides is relayed and checked by the server: distance, rate, sides. Defenders and clan members can fight raiders, guards attack raiders, and defenders cannot hurt each other.
- **Ending:** after 8 minutes, when all raiders are defeated, or when they retreat. Success = breach and loot; anything else is a failed raid.
- **Afterwards:**
  - a report goes to both sides;
  - a one-time reward that the server checks: XP for a successful attacker, XP and coins for defenders of a failed raid;
  - a 2-hour raid shield for the base and a 30-minute cooldown for the attacker.
- **What is never touched:** ownership of the base, world, house, shop or island, levels, XP, missions, achievements, character progression and identity. Broken pieces stay where they are until repaired.

**Multiplayer sync.** The server holds structure damage, storage quantities, the loot ledger, guard rosters, raid status and results, rewards and the raid logs (world and attacker). The host's guard and raider positions are relayed at 2 Hz.

**PC and Android.**
- The Security window and the raid loot window are responsive and touch-friendly (buttons, no drag needed).
- Attacking uses the existing attack (left click or the touch attack button).
- There are at most 6 raiders and 6 guards per post, and they reuse the existing character models.
- Simulation and rendering are distance-limited.

**Pending / limitations:**
- **No AI pathfinding.** Guards and raiders steer straight toward their target and around obstacles, and break the defensive piece in their way, so they can get stuck on complex terrain (guards unstick themselves).
- **Watchtowers can't be climbed.** They are functional (detection, warning, guard sight) but you cannot stand on them.
- **No offline raids.** Player raids only happen while someone who can defend is in that world.
- **Guard roster per world.** Guards are not shared between your different worlds.
- **No real-time PvP hit detection.** Player-vs-player damage is a server-checked "swing in range", not real-time hit detection; positions are the server's last known ones.

## Part 16: weather, seasons, natural events and the dynamic environment

Built on the Part 6 weather system. No duplicate managers were added:

| Spec name | Where it lives |
|---|---|
| WeatherManager, ClimateManager, TemperatureManager, EnvironmentManager | `WeatherManager.js`, extended |
| Climate rules (shared with the server) | new `js/data/climatedata.js` (`Climate`) |
| SeasonManager | new `SeasonManager.js` (`game.seasons`) |
| NaturalEventManager | `EventManager.js`, new event type `disaster` |
| WeatherAudioManager | `AudioManager.js`, extended |
| WeatherForecastManager | `WeatherManager.forecast()`, shown by the new `WeatherUI.js` |

**Weather types.** Clear, Sunny, Overcast, Light Rain, Heavy Rain, Thunderstorm, Fog, Mist, Windy, Strong Wind, Snowfall, Snowstorm and Heatwave. The Part 6 Ashfall (Dangerous Islands) stays, and Sandstorm is new (desert, Dangerous Islands).

**Weather rules (nothing random without rules).**
- **Transition graph.** Weather can only move to logical neighbours, for example clear → overcast → light rain → heavy rain → thunderstorm → rain → overcast. Rain can never start from a clear sky.
- **Weighting.** Each possible next weather is weighted by:
  - the island's climate;
  - the season (softened on tropical islands);
  - time of day: morning and night fog, the sun burning fog off at midday, afternoon thunderstorms;
  - temperature: no snow above 3 °C, rain turns to snow below 0 °C, heatwaves only in real heat.
- **Duration.** Each weather type has its own duration range.
- **Seeded plan.** About 36 game hours of weather are planned in advance from a seed kept in the save. The forecast shows exactly this plan, and the weather then follows it. Only world events can change it, and the forecast says so.
- **Admin control.** The Part 10 weather-frequency setting still applies.

**Transitions.**
- Weather blends over about 25 seconds: fog, light, sky colour, rain, snow and sand.
- Wind eases toward its target with gusts.
- Ground wetness, snow cover and flood water build up and fade over game hours.

**Rain.**
- Screen rain whose density depends on light or heavy rain, and drips from the roof edge when you shelter.
- Wet, darker ground with a sheen, and puddles on flat ground once it is soaked. The ground dries in sun, heat and wind.
- Visibility drops in heavy rain.
- Rain waters outdoor crops (shared farm rules), fills rain barrels and troughs, puts out unsheltered fires and makes you wet.

**Thunderstorms.** Darker sky and clouds, heavy rain, strong wind, lightning flashes, and thunder delayed by the strike's distance (sound travels 343 m/s).
- Severe weather is announced in advance from the forecast.
- **Change:** lightning no longer damages buildings. In Part 6 it took off 5 % of a random structure's HP.
- Storms reduce wildlife numbers and make animals take cover.

**Fog and mist.**
- Morning and night fog, and mist that the sun burns off at midday.
- How foggy it gets depends on the island: the Forgotten Island is the foggiest, then the mountain and the jungle.
- Fog thickens and lifts gradually, and visibility follows the fog distance.

**Wind.** Five levels: Calm, Light breeze, Moderate, Strong, Storm.
- Trees, palms, grass and bushes sway harder and lean with the wind.
- Sea waves get higher and clouds move faster.
- Screen particles drift with the wind.
- The wind sound gets louder, with a whistle on cold islands.
- Strong wind slows you down and makes unsheltered campfires use fuel faster.
- **Pending:** there are no flag objects in the game for the wind to move.

**Temperature and survival.**
- Air temperature combines day/night, season, weather and height, plus cold-wave or heatwave events.
- New cold-exposure and heat-exposure meters (0–100 %) sit alongside the existing body temperature, wetness, shelter, clothing and warmth.
- **Rules:**
  - Wet clothes make cold worse.
  - Shade always stops heatstroke.
  - A fire or a roof always stops freezing.
- Warnings appear before anything dangerous.

**Seasons.**
- **Calendar.** Day 1 is the first day of spring. Each season lasts `seasonDays` days: a new admin setting, default 25, which gives four seasons in the 100 days. After day 100 a new year starts.
- **What a season changes:**
  - temperature;
  - weather odds;
  - **daylight:** sunrise and sunset move, for example the mountain has 15 h days in summer and 9.2 h in winter;
  - crop growth (greenhouses are never slowed);
  - soil drying, and thirst in summer;
  - wildlife numbers and feeding;
  - leaf colour (autumn reds, a pale winter);
  - the mountain's snow line;
  - falling leaves in autumn wind;
  - birds and crickets.
- **Islands.** Effects are scaled per island: tropical islands (desert, jungle, Dangerous Islands) change little and never get snow.
- **Season changes** show a notification and a journal entry.

**Natural and seasonal events** (event type `disaster`).
- **The events:** Flash Flood, Heatwave, Cold Wave, Dense Fog, Heavy Snowfall, Spring Bloom (wild plants regrow) and Harvest Season (crops grow 50 % faster).
- **Choice.** The event is chosen by island and season, for example no floods on the snow island and no blizzards in the tropics.
- **How it runs:**
  1. A 1-hour warning that names the nearest shelter, with distance and direction.
  2. The event starts and changes the weather, temperature or water level.
  3. The event ends.
  4. Completion is tracked and rewarded with XP and coins, and the "Force of Nature" achievement.
- **No damage.** Events never damage buildings, inventories or saves (checked by the test).

**Floods.** Only on islands with low-lying ground (jungle, Forgotten Island, desert). Soaked ground plus heavy rain raises the water level by up to 0.35–0.5 m (more during a flash flood), which floods only the real low terrain. It drains slowly afterwards. Floodwater makes you wet; buildings are never damaged.

**Farming.** All of these feed into the shared crop rules, which the server also uses:
- season growth;
- dry, sunny and windy weather and summer drying the soil faster;
- frost hurting warm-weather crops outside;
- the harvest event;
- rain below freezing not watering crops.

Farming notes explain what is happening: rain watering the crops, frost, dry spells, storms and slow winter growth.

**Wildlife.**
- Fewer animals and shorter trips in heavy rain.
- Rest and drinking in midday heat; huddling in deep cold.
- In storms, prey heads for tree cover.
- Feeding changes with the season: heavy in autumn, light in winter.

**Audio.** Light rain and heavy rain sound different. Under a roof the rain drums, with drips. There is a cold wind whistle, gust sounds, seasonal birds and crickets, and rain hushes the wildlife. Everything goes through the Part 13 ambient and master volume.

**Forecast window** (L, or click the weather panel under the clock).
- **Now:** air, felt and body temperature, wind level, rain or snow chance for the next 6 h and 12 h, visibility, ground state and flooding.
- **Your exposure:** cold, heat and wet, plus shelter and clothing.
- **Season:** effects, daylight times, the season calendar and the island's climate.
- **Forecast:** the next 24 h as a timeline.
- **Events:** any natural event with its start or end time.

The HUD panel shows the season, weather (rain shown as snow when it is freezing), air and body temperature, wind, wet and shelter state, and a ⚠ before severe weather.

New settings:
- Weather panel (on/off);
- Weather forecasts & farming notes (danger alerts always show);
- Temperature unit (°C or °F).

**Saved with the world:**
- current and previous weather, transition, plan and seed, wind, ground wetness, snow cover and flood level;
- event temperature and flood state, through the event save;
- seasons experienced;
- body temperature and wetness.

Loading checks every value, so a damaged weather save cannot break the game: unknown types, impossible numbers and broken plans are replaced.

**Multiplayer.** The server is authoritative.
- It plans shared-world weather with the same rule file and sends the current weather, the plan and the world calendar.
- The season comes from the world's age, so everyone in a world has the same weather, forecast and season.
- Natural events are chosen from the event seed, so every player gets the same event; its weather starts after the warning.
- Server-side crop growth uses the season.
- A player who joins asks for the current weather as soon as their world has loaded.
- **Pending:** the time of day is still per player in shared worlds (Part 6 design), so lighting can differ between players while the weather and season are the same.

**Performance and low graphics.**
- Weather logic runs four times a second; seasons once a second. Particle counts are capped (at most 260) and follow the Part 13 effects quality and reduced-effects settings.
- The number of clouds follows cloud cover but never exceeds the quality limit.
- Wind, wet ground, snow and leaf colour are a few shader uniforms; there is no extra geometry or physics, and flooding just raises the water plane.

**Pending / not supported:**
- Rivers and lakes do not exist in the terrain engine, so they have no water level changes.
- Water does not freeze (the sea stays liquid; snow cover shows winter).
- There are no flags.
- Animals have no dens to shelter in; they use tree cover.
- The sandstorm is a screen and fog effect, with no sand piling up.
- Time of day is per player in shared worlds.

## Part 15: world map, mini-map, GPS, markers and exploration

The map is built from the existing Part 5 map (`ui.map` / `MapUI.js`) and `ExplorationManager` (`game.explore`). No new manager was added.

**Island map** (M key, or click the mini-map). It has four tabs: Island, World, Markers & Bases and Exploration.
- **Terrain.** Rendered once per island from the real heightmap and palette, then cached. Sea, beaches, grassland or forest and rock or mountain colours follow the real terrain height.
- **Region grid.** A1–F6.
- **Zoom and pan.**
  - Mouse: wheel, drag, and the + / − / ◎ buttons.
  - Keyboard: + / − to zoom, arrow keys to pan, C to centre on yourself.
  - Touch: two-finger pinch and drag.
  - Controller: left stick pans, bumpers or the right stick zoom, A sets the GPS at the crosshair, X places a marker, Y centres on you.
  - The map redraws only when something changes (at most once per frame while you pan) and every 0.4 s while it is open. It does not redraw while closed.
- **Fog of war has three states.** Unknown areas are dark, areas you explored earlier are dimmed, and the area inside your view radius right now is clear. At the start only the area around you is revealed. Fog is saved per island.
- **Markers.** Only real positions of things you have discovered, seen or own appear.
  - **Discovered places**, plus places revealed by a hint shown as ❔. Caves, the survivor settlement, landmarks and abandoned camps and depots each have their own filter.
  - **NPCs** at their live position, once you have met them or found their camp. Traders and NPCs with available quests are marked.
  - **Resources**: only nodes you have actually seen within 32 m, grouped by kind in 20 m cells. Each group shows available/total and is greyed out when depleted; the count updates as nodes regrow.
  - **Bases**: see below.
  - **Quests**: the tracked quest, plus every other active quest with a known place.
  - **Story notes, found vehicles, the active world event, teammates and the GPS destination.**
- **Clustering.** Markers close together merge into a numbered cluster below 4× zoom; click a cluster to zoom in. Markers off screen are not drawn.
- **Details panel.** Click a marker to see its name, details, distance, direction, coordinates and region, with these actions:
  - NAVIGATE (or double-click the marker);
  - EDIT / DELETE for your own markers;
  - SHARE (in a multiplayer world);
  - MAKE PRIMARY for a base;
  - MARK to place a marker on it.

**Filters.** Discovered places, caves, settlements, islands and routes, bases, NPCs, resources, quests, custom markers, teammates, vehicles and events. They apply immediately and are saved with the world.

**GPS.** Click anywhere on the map to set a waypoint, or press NAVIGATE on a marker.
- The HUD shows the real distance, a compass direction and an arrow relative to the camera. The map shows a dashed line, and the mini-map shows a ring or an arrow on its edge.
- Arriving within 6 m clears the waypoint.
- **Other islands.** Destinations on another island guide you to this island's dock first and then read "sail from the dock". A course set from the World tab ends when you land on that island.

**Custom markers.**
- Types: Home 🏠, Camp ⛺, Resource 🪵, Danger ⚠, Quest ❗, NPC 🧑, Cave 🕳, Treasure 💰, Island 🏝 and Custom 📌. Each marker has a name (24 characters) and a note (120 characters).
- To create one, click ADD MARKER and then the map, or click MARK MY SPOT. You edit markers in an in-map form, not a browser prompt.
- Markers can be edited and deleted, and are shown on the map and the mini-map.
- The limit is 50 per island. Invalid or off-map positions are refused and markup is stripped.
- The Markers tab lists your markers on all islands with GPS / edit / delete.

**Home and base locator** (BuildingManager).
- Your finished structures are grouped into bases (pieces within 16 m of each other). Each base marker sits at the real average position of its structures and shows its structure, shelter and storage counts.
- The largest base you own is your home automatically. Use MAKE PRIMARY to change it; the choice is saved with its position.
- Storage boxes appear at 2.5× zoom and above.
- NAVIGATE HOME also works from another island, through the dock.

**World tab.** All six islands in route order.
- Unknown islands are locked and unnamed.
- Visited or charted islands show their real terrain preview (rendered lazily, one at a time), status, difficulty, environment, resources, NPCs, quest count and the real crossing cost in fuel and hours. Visited islands also show map %, places, landmarks, caves and regions.
- SET COURSE needs a known route.
- The game has no shared sea chart with island positions. The world tab therefore lists islands by route instead of inventing positions on a fake archipelago map.

**Exploration tab.**
- World explored %, islands visited or charted, islands mapped to 80 %, and places, landmarks, caves, settlements, hidden places and regions across all islands.
- Per-island bars and a 6×6 region grid. A region counts as explored once more than half of its land is seen.
- Exploration achievements with real progress.
- Discovering an island adds "🏝 Discovered …" to the story journal and sends a notification.

**Progression links** (all from real stats):
- new achievements: Spelunker (4 caves), Cartographer (map 80 % of an island), Map Maker (three islands), Pathfinder (place 5 markers);
- a Cartographer lobby mission;
- existing Part 12 location XP, Part 14 gem rewards, island discovery and collections keep working through the same `onDiscover` and travel paths.

**Journal.** Quests with a known destination get a 🧭 NAVIGATE button. It picks the nearest known place on this island, or the dock if the destination is on a charted island.

**Mini-map.** Shows terrain, the shared three-state fog, discovered places, NPCs, bases, your markers and shared markers, the tracked quest, GPS (a ring, or an arrow on the rim), and teammates with their facing.
- North-up or rotating (existing setting).
- New **Mini-map zoom** setting: 50 / 90 / 150 m, also changed with the + / − buttons on the mini-map.
- Redraws about 5 times per second, and only draws things near you.

**Multiplayer.**
- **Shared markers.** Anyone in a shared world can share one of their markers. The new server op `map_marker` (add / edit / del) checks:
  - the island and position are valid;
  - the type, label and note are sanitised;
  - the world has at most 60 shared markers;
  - changes are rate limited (20 per minute);
  - only the author or the world owner may edit or delete a marker.

  Shared markers are stored on the world (persisted) and broadcast to the room as `wop` events.
- **Teammates.** Only real players in your world appear, with their synced position and facing.
- **Clan worlds.** In a clan-owned world the primary base shows as the Clan base and shared markers belong to the clan world.

**Saved with the world:** fog per island, discovered places, seen resources and NPCs, custom markers, primary base, per-island statistics, GPS destination, map filters and mapped islands.

**Pending / not supported:**
- **Rivers, lakes and villages.** The terrain engine has no rivers, lakes or villages. Water on the map is the real sea and shallows, and the only settlement type is the survivor camp. Nothing extra is drawn.
- **Archipelago chart.** There is no geographic chart placing the islands relative to each other (see the World tab).
- **Separate forest/jungle overlay.** Forest and jungle areas are shown only through terrain colour and the tree groups you have seen.
- **Teammate status.** Teammate health or status is not shown, because the server does not share it with other players.
- **Clan markers across worlds.** Sharing markers between different clan worlds is pending.
- **MissionManager.** Daily lobby missions have no world locations, so they have no map markers.

## Part 14: store, cosmetics, skins, rewards and collections
Open the **STORE** from the lobby (🛒). The lobby also has **LOCKER**, **COLLECTION**, **SEASON** and **EMOTES** buttons, and 🎁 DAILY opens the daily calendar. The Store & Locker screen shows your real survivor on the lobby stage. Drag to rotate, scroll or pinch to zoom, and preview idle, walk or run. Tabs: Store, Locker, Collection, Daily, Season and Wallet; on a keyboard, `[` and `]` switch tabs and Esc goes back.

**Fair by design.**
- Nothing is sold for real money and there are no loot boxes or random rewards.
- Every item has one fixed, visible way to get it, and the store, collection and item details all show it.
- Rarity (Common, Uncommon, Rare, Epic, Legendary) is visual only. No cosmetic changes damage, speed, durability, gathering or any other number.

**Currency** (`CURRENCIES`: `coins` and `gems`; both existed before and now go through the CurrencyManager).
- Each currency has a balance, validation (whole, positive numbers with a maximum; corrupted saves are repaired), one-time keys so a reward can't pay twice, daily caps on repeatable sources, and a transaction history of 300 entries with the source, note and balance.
- Every coin change in the game uses it: NPC trades and services, gifts, exploration, events, wildlife, quests, levels, achievements, the trader and the store.
- Gems are earned from:
  - survival days, plus day 10/25/50/75/100 milestones (per world);
  - story chapters, new islands, fully explored islands and hidden locations (once each per profile);
  - level-ups, achievements, daily and group missions, world events and NPC quests (with daily caps);
  - NPC friendship levels and building milestones (every 10 structures or 5 upgrades);
  - story endings, collections, seasons and the daily calendar.

**Cosmetics.** 168 items, each with an ID, name, description, category, rarity, icon, visual, unlock requirement, unlock status and equip status:
- shirts (patterns), jackets (open, vest, hoodie, coat), pants and shorts, shoes and boots, gloves;
- 17 hats, 7 hair styles, 6 hair colours, face accessories and glasses;
- 11 back items (backpacks, cape, quiver, surfboard and more);
- 12 emotes and 5 idle animations;
- 13 tool skins, 10 vehicle and boat paint jobs, 7 house paints and 24 decorations.

Every item visibly changes the real character model or object; an automated test checks each one. The four classic shop outfits and accessories from Part 1 are part of this system, and their ownership was migrated.

Unlocks come from:
- player level, achievements, story chapters, island visits and full exploration;
- world events, lobby missions, collection milestones and crafting;
- NPC friendship and NPC quests (Old Tom, Mira and Koa give quest gifts);
- statistics, seasons, the daily calendar, and the store.

Condition-based unlocks happen automatically, with a popup and a notification.

**Equipment and preview.**
- Slots: head, hair, hair colour, face, glasses, shirt, jacket, pants, shoes, gloves, back, idle animation, five tool-skin slots and an 8-slot emote wheel.
- You can equip, unequip, replace, and preview.
- Try-on works even for items you don't own. Compare switches between the preview and what you wear now; Reset and Try-without work too. Confirm Look saves only owned items.
- Incompatible combinations are removed automatically (e.g. a hoodie removes the hat).
- Cosmetics show over worn clothing on the lobby survivor, the in-game survivor, the inventory portrait and other players.
- In-game: Inventory → **Wardrobe** lists your cosmetics separately from the backpack (they are never consumed, dropped or traded) and lets you equip them.

**Emotes.** Wave, Point, Sit, Friendly Greeting, Celebrate, Island Dance, Laugh, Victory, Clap, Salute, Shrug and Flex are real animations.
- Play them from the emote wheel (**G**, or keys 1–8 while it is open) in game, or from the lobby or store preview.
- 1.5 s cooldown.
- Blocked while driving, swimming, sitting on furniture, building, gathering or in the air.
- Moving cancels an emote; sit and dance loop until then.

**Decorations, paint and skins.**
- 24 decorations: furniture, plants, lamps (they light the base at night), flags, a wall banner and painting, garden and outdoor pieces, and paths.
- Place them from Build mode → **🪴 Decor**. They are free and limited to 80 per world, with no collision, no storage, no tool wear and no weather damage, and they never block other building.
- **Paint**: Build mode → aim at a structure → 🎨 PAINT (**P**) cycles through your house paints. It never hides damage.
- **Vehicle and boat paint jobs**: an action in the vehicle panel.
- **Tool skins** recolour the hammer, axe, pickaxe, knife and hoe in your hand. The tool keeps every stat.
- Paint, paint jobs and decorations are saved with the world.

**Collections.** Island Explorer (Desert, Jungle, Mountain, Snow, Forgotten), the five Seasonal collections, Achievement Rewards, Friends of the Islands, Character Customization, Emotes & Animations, Building Decorations, and Tool & Vehicle Skins.
- Each shows its completion percentage, the items you have and haven't got, and the remaining unlock requirements.
- A completed collection pays gems and a badge, once.

**Daily rewards.** A 28-day calendar of coins, gems, XP, items and four calendar-only cosmetics, with streak bonuses on days 3, 7, 14 and 30 and a history.
- Missing a day never loses calendar progress; only the streak restarts.
- A calendar cosmetic you already own becomes 40 gems.
- Offline, the device clock is used, and turning it back can't claim again. Online, the server records each claim.

**Seasons.** The seasons are Winter Survival (Dec–Feb), Anniversary (Jan 10–31), Desert Adventure (Mar–May), Summer Island (Jun–Aug) and Jungle Explorer (Sep–Nov). They repeat every year.
- Each season has event missions, measured from when the season started for you, with rewards claimed once and a final reward.
- Seasonal items are only earned there.
- Adding a season is one entry in `SEASONS`.

**Rewards.**
- World rewards (quests, daily and group missions, events, endings) still go through the Part 9 RewardManager. It now also pays gems and cosmetics, keyed per world.
- Profile rewards (daily, seasons, collections) use `game.cos.reward`, keyed per profile.
- Part 12 level and achievement claims pay their gems once.
- Every claim is saved straight away, notified and recorded in the reward history.

**Multiplayer.**
- Your equipped look is sent to the server only when it changes. The server validates it and stores the result:
  - unknown items, wrong slots and incompatible combinations are dropped;
  - level and achievement items need the server's own level and validated achievements;
  - only owned emotes stay on the wheel.
- Other players fetch your look once when they meet you, then get updates. They see your cosmetics, your tool skin and your emotes.
- An animation for an emote you don't own is replaced by idle.
- Decorations, house paint and paint jobs in shared worlds are checked against what you own.
- The server also checks daily claims against its own clock.
- Admins see coins, gems, cosmetics, collection % and daily streak in the player summary.

**Performance.**
- Store screen: only the open tab and category are drawn.
- Item icons: decoration and tool-skin icons are rendered from their models only when first shown, then cached. The 3D preview uses the one lobby character, and its try-on loadout is thrown away when you leave.
- Models: skinned tools, painted vehicles and decorations are cached meshes, built when first used.
- Rendering and sync:
  - decoration lights are only added at night within 40 m, and still capped by the Part 13 lighting quality;
  - your look syncs only on change.

Code:
- `js/data/cosmeticdata.js` (CosmeticDatabase data): items, emotes, decorations, seasons, collections, calendar and gem sources.
- `js/managers/CosmeticSystem.js` (`game.cos`): CosmeticDatabase, CurrencyManager (`game.currency`), CosmeticManager, CosmeticEquipmentManager, StoreManager, CollectionManager, DailyRewardManager, SeasonalEventManager, EmoteManager.
- `js/models/models10.js`: decoration models and the tool re-skin.
- `js/ui/StoreUI.js`: store screen, popups and emote wheel.
- Integrated with CharacterManager, `character.js` (cosmetic geometry, emotes and idle styles), InventoryUI, BuildingManager, VehicleManager, RewardManager (Part 9), PlayerProgression (Part 12), NPC, Exploration, Event and Story managers, MultiplayerManager and the server.

## Part 13: settings, graphics, audio, controls, accessibility and performance
Open **SETTINGS** from the lobby or the pause menu. The window has a sidebar with eight sections: Graphics, Audio, Controls, Camera, Gameplay, Accessibility, Language and Performance. Each setting shows its current value and a short description, and the window works with mouse, touch, keyboard (Tab and arrow keys, Enter) and controller (D-pad and A/B).

How saving works:
- Changes preview straight away.
- **APPLY** keeps them, **SAVE** keeps them and closes the window, and **CANCEL** puts back what you had.
- **RESET TO DEFAULT** asks first. It can reset just the current section or all settings, and it never touches your profile, progress or worlds.
- Closing the window with unsaved changes asks you what to do.
- Settings are saved on the device with your player profile. Old saved settings are converted automatically, and invalid values (bad numbers, reserved keys, unknown options) are replaced safely.

**Graphics.**
- Presets: Low, Medium, High and Ultra. Changing any single option switches the preset to **Custom**.
- Shadow quality: off, or 1024/2048/4096 shadow maps with 1, 4 or 9 filter samples (capped by what the GPU supports).
- Lighting quality: 1, 2 or 4 point lights at once.
- Effects quality: rain/snow/ash density, fire sparks and number of clouds.
- Foliage: grass density from 25% to 100%, plus shrubs.
- View distance.
- Resolution: 50–150%, where anything above 100% is supersampling.
- Display mode: windowed or fullscreen.
- Anti-aliasing: multisampling, applied after a reload (the window offers a reload button).
- FPS limit, brightness, gamma (applied in the shaders) and UI scaling.
- On the first start the game picks a preset for the device: Low on software renderers or weak machines, Medium on phones. If the game runs below 24 FPS for 8 seconds, it can lower the preset one step, once per session; you can turn this off.
- Two options are shown as not applicable instead of being faked: texture quality (the models have no texture images) and VSync (the browser always syncs).

**Audio.**
- Separate channels for master, music, sound effects, ambient sound and UI sounds.
- Mute, music on/off and ambient on/off.
- A test sound for each channel, and an audio reset.
- Changes apply immediately.

**Controls.**
- 33 rebindable actions:
  - movement and actions;
  - menus: map, inventory, crafting (new, **I**), build, journal, progression, chat, social, notifications;
  - build-mode keys;
  - separate vehicle controls.
- Conflict detection is aware of context, so building's M and the map's M don't clash. When a key is already in use, the window explains it and lets you swap the keys, remove the key from the other action, keep both, or cancel.
- Esc cancels remapping. Esc, Enter and the hotbar keys 1–6 are reserved.
- Reset to the default keys at any time.
- HUD key hints and on-screen help follow your bindings.
- Mouse sensitivity.
- **Controller** support: standard gamepad layout, dead zone, look speed, and menu navigation.
- **Touch controls** (Auto turns them on for touch screens):
  - a movement joystick that also drives vehicles;
  - swipe on the right side of the screen to look;
  - jump, interact (hold), attack, sprint, crouch, use item, inventory, map, build and menu buttons;
  - adjustable button size, opacity and swipe speed;
  - a layout editor for dragging buttons, which marks any button that covers the HUD or another button;
  - a layout reset.
  - On touch screens the HUD becomes more compact so the default layout covers nothing, on phones as well as large screens. Keyboard and mouse options are hidden on devices without them.

**Camera.**
- Overall, horizontal and vertical sensitivity, and invert Y.
- Camera distance, field of view and camera smoothing.
- Camera shake on/off and intensity. Shake happens when you are hurt, during quakes and lightning, and in crashes.
- Shoulder side: left, centre or right.
- Vehicle camera: distance, whether it follows the vehicle's direction, and field of view that widens with speed.

**Gameplay.**
- Difficulty and survival difficulty for the current single-player world. They are saved with the world, and shared worlds keep the server's difficulty, so a personal setting can't make a shared world easier.
- Day length.
- Show or hide: HUD, status bars, **mini-map** (new: explored land and discovered places only; north-up or rotating), compass, objective tracker and waypoint guidance.
- Notification level: all, important, or warnings and rewards only. Danger alerts always show.
- Interaction hints: full, minimal or off.
- Crosshair: dot, cross, circle or off, plus size.
- Autosave every 1, 2, 5 or 10 minutes, or off. The game still saves when you sleep, quit or close the page.
- Optional camera re-centring while walking.
- Early survival reminders. Critical warnings always show.

**Accessibility.**
- Text size and UI scaling.
- Subtitle size and background. The game has no voice-over, so these apply to NPC speech bubbles, dialogue and story narration.
- High contrast.
- Colour-blind friendly UI (protanopia, deuteranopia, tritanopia): changes UI colours, status bars and rarity colours.
- Reduced camera movement, reduced screen effects (no flashes, lighter weather) and motion reduction (no animations or transitions).
- Toggle instead of hold for sprint, crouch and observe; tap once to keep gathering.
- Clear interaction prompts and readable menus.
- Keyboard navigation with a visible focus outline.

**Language.** English and **Bangla**.
- The settings and new UI use localisation keys. Existing game text is translated through a source-text catalogue, with patterns for messages that contain values.
- Translated: menus, buttons, settings, the HUD, prompts, notifications, all 147 item names, categories, rarities and common messages.
- Quest, story and NPC dialogue text that has no translation yet stays in English (a controlled fallback).
- Player-written text (chat, names, bios) is never translated.
- The language is detected from the browser on first start and remembered.

**Performance.**
- Presets: Quality, Balanced (60 FPS) and Battery saver (30 FPS, shadows every second frame, slower HUD refresh). Changing a value switches the preset to Custom.
- FPS monitor: frame rate, frame time, draw calls and memory.
- Shadow update rate and HUD refresh rate.
- Low-power menus (30 FPS in menus).
- Automatic battery saver below 20% while unplugged, where the browser reports the battery.
- Optimisations: shadow maps are freed when resized, the mini-map redraws 5 times a second and only while visible, and the settings window only draws the open section (it opens in a few milliseconds).

Code:
- `js/data/settingsdata.js`: schema, presets, actions and touch layout.
- `js/data/lang.js`: English and Bangla text.
- `js/managers/SettingsManager.js`: validation, migration, apply, presets, draft/apply/cancel, device detection and the performance monitor.
- `js/managers/InputManager.js`: bindings, toggles, gamepad and touch input.
- `js/managers/I18nManager.js`: localisation and the DOM translator.
- `js/ui/SettingsUI.js`, `js/ui/TouchControls.js`, `js/ui/MiniMapUI.js`.

The settings are wired into the renderer, WorldManager (foliage, clouds, sparks), WeatherManager, AudioManager, PlayerCamera, PlayerController, VehicleManager, BuildingManager, InteractionManager, UIManager and GameManager (frame limiter, autosave, world difficulty).

## Part 12: achievements, XP, levels, skill tree and player progression
Open **PROGRESSION** with **K**, the level chip on the HUD (top right), the lobby button or the profile window.

**XP.** Every award goes through one place (`XPManager.add`) and comes from a real game event:
- gathering, crafting, building, upgrades and repairs, planting, harvesting, cooking, animal products, NPC trades and friendship levels, vehicle repairs and trips, and exploring the map (per unit, through `game.stats`);
- the first visit to each location (secret areas pay more), the first visit to each island, each new survival day, milestones and their objectives, quests and missions, world events, combat and achievement rewards.

Invalid values (negative, NaN, non-numbers, infinite or above 2,500) are rejected. One-time events carry a key and pay once: per world for days, locations and milestones; per profile for islands and rewards. Each activity has a **daily cap per world** (gathering 220, crafting 280, building 340 and so on), so repeating one action can't be farmed. All values are in `js/data/progressiondata.js` (`XP_CONFIG`). Admins also get a global **Player XP rate** (0.25–4×) under *Settings → Game*.

**Levels.** Levels 1–50. Level *n* → *n+1* needs `150 + 55·(n−1)^1.3` XP: 150 XP for level 2, about 4,600 total for level 10 and 187,000 for level 50. The window shows current XP, XP to the next level, total XP, where your XP came from and the level history. A level-up plays an animation, sends a notification and gives:
- one skill point, plus extra points at some levels;
- coins, straight away;
- for 22 levels, items, recipes or island charts. These are claimed in-game under *Rewards*: seeds, blueprints, backpacks, tools, armour, clothing, accessories, the Vegetable Soup and Hearty Stew recipes, and the Mountain and Snow charts.

Every reward is paid once and goes into the real inventory, recipe or chart system.

**Skill tree.** 24 skills in six trees: Survival, Gathering, Building, Farming, Crafting and Exploration. Each tree has tier-1 skills and tier-2 skills; tier-2 skills need a player level and a tier-1 skill from the same tree. Every skill hooks into the system it names:
- Survival: hunger/thirst drain, stamina regen, damage taken, cold and wind penalties;
- Gathering: extra resources, tool wear, discovery-find chance, secondary drops;
- Building: build speed, structure HP, dismantle refund, weather wear;
- Farming: extra crops, farm XP, seeds back, animal products;
- Crafting: craft speed, ingredient refund, repair-kit strength, three Artisan recipes;
- Exploration: move speed, map reveal radius, discovery coins/XP, vehicle fuel use.

Skill points come from levels, the major story quests (ms_05/10/15/20/25), exploration milestones (3 and 6 islands visited, every location on an island) and special achievements. Each source is keyed, so it can't pay twice. The window shows the balance and a skill-point history.

**Achievements.** 49 achievements in 12 categories: Survival, Exploration, Building, Crafting, Farming, Wildlife, Quests, NPC, Vehicles, Multiplayer, Collection and Milestones. Each one has a condition read from real statistics, a progress bar, an unlock popup and a reward claimed once (XP, coins, skill points, items or recipes). Every achievement is also a badge, and 13 of them give a **title** (Survivor, Explorer, Builder, Farmer, Craftsman, Island Pioneer, Master Survivor and more). Choose a title in *Titles & Badges*; it shows on your online profile and in chat.

**Statistics.** Survival days, best day, resources gathered, items crafted, buildings, crops harvested, locations, islands, quests, NPC interactions, vehicles, achievements, XP, level, skill points, items discovered, predators driven off and deaths.

**Saving.** Progression belongs to the player profile (`profile.prog`), so it carries across worlds. Old profiles are converted: earlier XP is kept, and levels already reached still pay their skill points and rewards. Each world save now has an id, which keeps one-time keys working after a reload.

**Multiplayer.** XP, levels, skill points, achievements and rewards are per player. The server validates the multiplayer achievements against its own data ("Not Alone" needs a real friend, "Clansman" a real clan), drops unknown achievement ids, caps the level at 50, and only accepts a title the player has earned. Admins see each player's level, total XP, skill points, skill levels and achievement count in the player detail.

Code:
- `js/data/progressiondata.js`: configuration and data.
- `js/managers/PlayerProgression.js`: XPManager, LevelManager, SkillTreeManager, AchievementManager, PlayerRewardManager (the RewardManager for progression), PlayerStatisticsManager, TitleManager, and ProgressionSystem (`game.prog`).
- `js/ui/ProgressionUI.js`: ProgressionUIManager.

Tested with a data-integrity check, a single-player browser test and a two-player test against the real server (plus the full Parts 2–11 regression suite).

## Part 11: chat, friends, clan chat and social interaction

All social features run on the game server (`node server/server.js`). Offline there are **no simulated players or messages**: the chat says it needs the server, and only this device's own game notifications are shown.

### Chat (Social window `O` → **CHAT**, quick chat `Enter`/`T` while playing)
- **Five channels, each with its own tab and unread count:**

  | Channel | Who receives it | Stored? |
  |---|---|---|
  | **Global** | Everyone on the server | Yes, the last 400 |
  | **Local** | Your room in the lobby; in a shared world, only players within the **local chat range** (admin setting, default 40 m). The panel lists the players in range. | No — live only |
  | **Team** | Team members only | Yes, while the team exists |
  | **Clan** | Clan members only | Yes, the last 300 |
  | **Private** | The two people in the conversation | Yes, the last 500 per conversation |

  The server checks who may receive each message and who may read each history.
- **Every message has** an ID, sender name, avatar colour, optional title (an earned achievement) and timestamp.
- **History is paginated:** "Load older messages" fetches pages of up to 40.
- **No duplicates:** messages are de-duplicated by ID, so live pushes and loaded history never show twice.
- **Private messages:**
  - A conversation list with the last message and an unread count, plus a player search to start a new one.
  - Messages to offline players are stored. The player sees the unread count when they sign in, and opening the conversation marks it read.
  - Only the two participants can load a conversation.
- **Player menu:** click any name to view the profile, send a message, add a friend, invite to a team or clan (if your role allows), join their world, mute, block, report the player or report that message.

### Friends
- Search by name or ID, send, accept, decline or cancel requests, remove friends, block or unblock.
- Online and offline status with last seen, a profile preview, and invites to a team, room or world.
- The server refuses duplicate requests, requests to yourself, requests to or from blocked players, and requests the other player's privacy settings don't allow. Friend lists update for both players at once.

### Teams
- The leader creates the team (up to 6) and can:
  - invite online friends, or anyone by ID if that player's privacy allows it;
  - decide whether **all members can invite** or only the leader;
  - hand over leadership and remove members.
- Invitations arrive as notifications. Team chat and its history are for members only.

### Clans (additions to Part 4)
- **Clan chat permission:** everyone can post, or officers only.
- **Officers** can invite, approve requests and remove plain members. The leader can do everything.
- **Clan notifications:** invitations, join requests (sent to officers), new members, role changes, removal, disbanding.
- **Clan activity feed:** invites, requests, joins, leaves, removals, role changes, donations, items taken from storage and settings changes.

### Player profile
- **Shows:** name, avatar, player ID, level, character, clan, online status / last seen, days survived, island discoveries, islands, achievements (milestones and story endings earned in any world), friend count and when they started playing.
- **Customisation:** avatar colour, a 140-character "about me", and a **title** chosen from your earned achievements. The server refuses titles you have not earned.

### Privacy (Profile tab, all enforced by the server)
- **Profile:** everyone, friends or nobody. A hidden profile hides stats, bio and achievements.
- **Online status:** everyone, friends or nobody. "Nobody" makes you appear offline, with no presence updates or online alerts.
- **Friend requests:** anyone, friends of friends, or nobody.
- **Private messages:** anyone, friends or nobody.
- **Team invitations and clan invitations:** anyone, friends or nobody each.
- **World joins:** friends, anyone with access, or nobody. "Nobody" also blocks room invitations.
- **Notification preferences:** see below.

### Notifications (🔔 on the HUD — key `N` — and in the lobby, or Social → ALERTS)
- **Social notifications come from the server:**
  - friend requests and accepted requests
  - clan invitations and clan activity
  - team invitations and private messages
  - player activity: a friend comes online, a player joins your team
  - moderation notices

  They are stored, so read and cleared state is the same in every session.
- **Game notifications come from real events on this device:**
  - quest updates (accepted, completed, failed, claimed)
  - mission rewards (board and daily missions)
  - island and story discoveries
  - world events
- **Notification center:**
  - Filters: all, unread, social, game.
  - Click an entry to mark it read. Mark all read, clear, load more.
  - Quick actions: open the conversation, the friend requests, the clan, the team or the journal.
  - Repeats collapse, for example "×3" for several messages from the same person.
- **Settings:** show/sound for each type. Switching off a social type stops the server from creating it at all. Sounds: a chime for notifications and a different one for messages.

### Moderation and safety
- **Report a message (⚑):**
  - The server attaches the stored message and the messages before it as evidence. The text is taken from the server's copy, not from the client.
  - You can only report messages you could actually see, never your own, and each message only once.
- **Report a player.**
- **Mute (personal):** stored on the server. That player's messages stop being delivered to you on every channel and are hidden from your history.
- **Block:**
  - Removes the friendship and cancels requests.
  - Stops their messages, requests and invites.
  - Hides the conversation.
- **Spam prevention:**
  - Rate limit: 6 messages per 8 s.
  - Repeated and character-flood messages are refused.
  - Global slow mode (admin setting).
  - Flooding three times within a minute gives an **automatic 60-second cooldown**, recorded in the moderation log.
- **Admin integration (Part 10 admin panel):**
  - Reported messages appear with their context in the report.
  - Admins can **remove a message**: it is replaced in every stored history and on every open chat screen, and the removal is logged.
  - Admin mutes and suspensions apply to every channel.
  - Settings: global chat on/off, local chat range and global slow mode.

### Data stored by the server (`server/data/db.json`, included in admin backups)
- **Per player:** relationships, friend requests, friend and block lists, personal mutes, privacy, notification preferences, bio, title and achievements.
- **Messages:** global chat history, private conversations (with read state for each participant) and clan chat.
- **Clans and teams:** the clan activity feed is stored. Teams and their chat live in memory: a team exists while its members are connected.
- **Notifications:** the last 150 per player.
- **Moderation records:** reports with message evidence, and moderation log entries.

## Part 10: admin panel, game management and developer control

### Getting started
1. Start the server: `node server/server.js`.
2. Open **`http://localhost:8787/admin/`**.
3. **First run:** the server writes a one-time setup code to `server/data/admin-setup-code.txt` and prints that path in the console. Enter the code there to create the **Owner** account. The code is then deleted.

Admin accounts are separate from player identities. Players have no route into the admin system: the game WebSocket has no admin handlers, and a player token is not accepted as an admin token.

### Security
- **Passwords:** scrypt with a salt for each account. Minimum 10 characters, with both letters and digits.
- **Sessions:**
  - Each session is a random 256-bit bearer token, stored on the server only as a SHA-256 hash.
  - It expires after 30 minutes idle or 8 hours in total.
  - Signing out revokes the token. Changing your password ends your other sessions.
- **Every endpoint checks the session and the role permission on the server.** The admin page only hides menu items as a convenience; the server refuses the action anyway.
- **Rate limits:** logins are limited per IP. 5 failed logins lock that username from that IP for 15 minutes. The API is limited per session. Request bodies are capped at 256 KB.
- **Admin page headers:** a strict Content-Security-Policy (no inline scripts or styles), `X-Frame-Options: DENY` and `no-store` caching.
- **Players never see** admin data or admin IDs. Players receive only the public content and settings.

### Roles and permissions

| Role | Can do |
|---|---|
| **Owner** | Everything, including restoring backups and managing every account. |
| **Super Admin** | Everything except restoring backups. Can manage accounts below their own role. |
| **Admin** | Players, moderation (including suspensions), reports, content (create, edit, disable, delete admin-made records), world events, settings, analytics and audit log. Can view admin accounts. |
| **Moderator** | View players. Warn, restrict chat or kick (restrictions limited to 7 days, no permanent ones, no suspensions). Handle reports. View content, events and the audit log. |
| **Support** | View players and reports. Add investigation notes and start reviews (cannot close reports). |

- Nobody can create or change an account at or above their own role, except owners.
- The last owner cannot be demoted or disabled.

### Sections
- **Dashboard (real data only):**
  - Registered and online players, islands, NPCs, items and quest definitions.
  - Active quests, as reported by players' games.
  - Active world events in shared worlds, active clans, worlds, rooms, open reports and restricted players.
  - Server status: uptime, protocol, Node.js and content revision.
  - System health: memory, event-loop lag, database size, last save, audit integrity and admin sessions.
  - Recent server and admin activity, latest reports and online players.
- **Players:**
  - Search by name or ID, and filter by online, restricted or reported.
  - Profile: ID, account status, clan, friends, worlds and privacy.
  - Progress: day, chapter, islands, main story, quests, discoveries, survival stats, building, farming, vehicles and NPCs. This is reported by the player's game; single-player progress lives on their device.
  - Reports against the player and by the player, and their moderation history.
- **Moderation:**
  - Actions: warn, restrict chat (timed or permanent), lift a chat restriction, kick, suspend (timed or permanent) and lift a suspension.
  - Every action needs a reason and confirmation. It is stored with the admin ID, player ID, action, reason, time, duration and linked report.
  - **Enforced by the game server:** muted players cannot use any chat (including private messages). Suspended players are disconnected and cannot sign in until the suspension ends or is lifted.
- **Reports:**
  - Players report from the game with a category: spam, harassment, cheating, offensive name, griefing or other.
  - Statuses: Pending → Under review → Resolved / Rejected. Closing a report needs a resolution note.
  - Investigation notes, status history and the reported player's moderation history. A moderation action can be taken straight from the report.
- **Content management** (Items & economy, NPCs, Quests & missions, Islands, All content): 16 content types:
  - Items and item categories, crafting recipes, resources and buildings
  - Farming crops and animals
  - NPCs (including trading inventory and island) and relationship levels
  - Quests and missions, and story chapters
  - Islands (including unlock requirements, special resource nodes and survival rates), exploration locations, vehicles, loot tables and world events

  How it works:
  - **Shipped data is never deleted.** It can be edited, and recipes, quests and events can be disabled.
  - **Admin-made records:** new items, recipes, NPCs and quests or missions can be created. They can be deleted only after typing the ID to confirm, and only when nothing uses them. A deleted ID is never reused, so reward records stay unambiguous.
  - **Validation:**
    - Field types and ranges are checked.
    - References must exist (items, NPCs, quests, islands, discoveries), and IDs cannot be duplicated.
    - A recipe cannot use its own product, and loot ranges must make sense.
    - Quest objectives may only use known statistics, quest requirements cannot loop back to the quest, and rewards must be valid.
    - Quest items cannot be sold.
  - **Main story protection:** objectives, requirements and the quest giver are locked, so the progression stays valid. Text and rewards can still be edited.
  - **Same rules everywhere:** `js/data/contentschema.js` is shared by the server and the game, so the rules are identical on both sides.
  - **Live updates:** connected players get each change at once. It is also cached on their device for single-player games.
  - **Change history:** every change, with a one-click revert. Each change is audited.
  - **Quest editor:** a live preview of how the quest will look in the game.
- **Islands:** each island's status (players who visited, shared worlds running), unlock requirements, resources, survival rates, NPCs, quests and exploration locations, with links to the editors.
- **World events:**
  - Active events (with **End**) and upcoming events in running shared worlds (with **Start event**: type and duration).
  - Event configuration (weight, duration, cooldown, enabled) and a history of every event.
  - Starting or ending an event needs permission and confirmation, and is audited. Only one event can run per world. Single-player-only events (expedition, mysterious lights) cannot be started in shared worlds.
- **Settings:**
  - **Game:** difficulty preset (easy, normal or hard sets the survival values), hunger and thirst drain, damage taken, default day length, bad-weather frequency, wildlife spawn, resource regrowth, crop growth, NPC prices, NPC friendship gain, NPC wandering and world event frequency (0 = off).
  - **Server:** message of the day, chat on or off, new registrations, reports on or off, maximum players per room, and server weather and events in shared worlds.
  - All values are validated against a schema and are sent to every player.
- **Analytics:**
  - **Server-recorded daily counters:** logins, new and active players, peak online, chat, trades, worlds started, building, farming actions, gathering, vehicle rides, locations discovered, world events, event claims, story discoveries and reports.
  - **Sums of players' progress summaries:** progression by chapter, island exploration, quests, farming, building, resources, vehicles, NPC interactions, events and deaths.
  - Each panel shows "No data recorded yet" when there is nothing.
- **Audit log:**
  - **What is logged:** logins (successful, failed and locked), logouts, account and permission changes, password changes, denied permission attempts, moderation, report updates, every content change or revert, settings changes, world events, backups and restores.
  - **Each entry has:** admin ID, action, target, time, result and reason.
  - **Tamper evidence:** the log is append-only (no endpoint changes it) and **hash-chained**. "Verify integrity" detects any edit to the stored file, and the dashboard shows the result.
- **Backups:**
  - **Making them:** a backup is made automatically at every server start and on demand. The newest 30 are kept in `server/data/backups/`.
  - **Restoring (owners only):** you must type RESTORE. A safety backup of the current data is made first. Admin accounts and the audit log are never overwritten by a restore.
- **My profile:** your account, role and permissions, active sessions, password change and your recent actions.

### How it connects to the game
- **Content:** `contentschema.js` applies content overrides on top of the shipped data in both the server (the catalog, plus item validation for storage and trades) and the browser (`ContentManager`).
- **Disabled content:**
  - Disabled recipes are hidden and cannot be crafted.
  - Disabled quests stop being offered; quests already in progress continue.
  - Disabled events are never scheduled.
- **Admin-created content in the game:**
  - New NPCs spawn on their island's camp with their own shop.
  - New items work everywhere: inventory, crafting, loot and shops.
- **Where the settings are used:** survival drain, damage, day length (when the player has not chosen their own), weather, wildlife, resource regrowth, crop growth, NPC prices and friendship, NPC wandering, single-player events, and server weather and events in shared worlds.
- **Player progress summaries:** the game includes a short progress summary when it updates the player's profile. The server clamps the numbers and filters the lists.

## Architecture
```
index.html            UI layout for every screen and window
css/style.css         Survival-game UI theme
js/engine/            math.js (vectors, matrices, noise) · geometry.js (low-poly builder) · renderer.js (WebGL2: shadows, sky, water, fog, point lights)
js/models/            models.js (props, building pieces, items) · character.js (jointed humanoid + procedural animation)
js/data/gamedata.js   Items, recipes, build pieces, islands, missions, shop, rewards, tips
js/managers/
  GameManager.js      Main loop + game-flow state machine
  PlayerController.js Movement, collision, survival stats
  PlayerCamera.js     Third-person orbit camera, collision, aim ray
  InventoryManager.js Containers, stacking, durability, equipment, sorting, drop, item use
  InteractionManager.js Reusable interaction prompts/actions (providers)
  ProgressionManager.js Milestones, unlocks, journal objectives
  ResourceManager.js  Harvestable nodes, loot, depletion, respawn
  CraftingManager.js  Recipes and timed crafting queue
  BuildingManager.js  Placement, snapping, validation, construction
  UIManager.js        Screens, panels, HUD, icons, drag & drop
  SaveManager.js      Profile, settings, world slots (localStorage)
  WorldManager.js     Lobby and island generation, colliders, ground queries
  DayNightManager.js  Clock, sun/moon, sky and lighting
  CharacterManager.js Roster, outfits, accessories, preview
  IslandManager.js    Terrain generator, unlocks, preview rendering
  AudioManager.js     Generative music, ambience and sound effects (Web Audio)
  NetworkManager.js   WebSocket client: connect, identity, requests, pushes, reconnect/resume
  MultiplayerManager.js Shared worlds, remote players, server-confirmed building/storage, trades
  NPCManager.js       Survivors' Camp NPCs: schedules, behaviour, friendship, shops, services
  QuestManager.js     Quest database, objectives, statuses, rewards
  ExplorationManager.js Exploration places, rewards, fog of war, waypoints, markers, charts, travel
  VehicleManager.js   Vehicles: restoration, driving physics, storage, persistence, multiplayer sync
  WeatherManager.js   Climate, weather, shelter, body temperature & exposure effects, precipitation overlay
  WildlifeManager.js  Animals, predators & enemies: spawning, habitats, AI state machines, combat, journal, MP replica
  EventManager.js     World events: scheduling, effects, props, rewards, persistence, server-driven in MP
js/ui/SocialUI.js     Multiplayer/friends/profile/clan/team/chat/world screens, invites, chat overlay
js/ui/NpcUI.js        NPC dialogue, NPC trading window, Quest Journal
js/ui/VehicleUI.js    Vehicle repair/interaction screen and driving HUD
js/ui/MapUI.js        Island map, GPS HUD, discovery cards, boat travel screen
js/ui/ThreatUI.js     Alert stack, danger ring, target bar, conditions chip, event tracker, wildlife journal
js/data/wildlifedata.js Species, rare animals, habitats, island threat levels
js/models/models6.js  Procedural creature models and event props
js/data/islanddata.js Vehicles, per-island places/rewards/NPCs/survival, travel costs
js/data/farmdata.js   Crops, fertilizers, plots, animals, pens, cooking stations & recipes, farm levels + the pure
                      farm rules (growth, animal care, cooking, every farm action) shared by browser and server
js/models/models7.js  Crop growth-stage models, farm structures, chicken rig, farm/food item icons
js/managers/FarmManager.js Farm simulation (single player), visuals, animal behaviour, interactions, server ops in MP
js/ui/FarmUI.js       Plot panel, animal care, cooking interface, recipe book, Journal FARM tab
js/data/itemdb.js     ItemDB (central item queries), equipment slots, stat info, loot tables + Loot roller
js/models/models8.js  Clothing, accessories, backpacks, improved tools, kits, quest items, hidden caches
js/ui/InventoryUI.js  Equipment panel + character preview, item inspection, wardrobe, quest pouch, collection, loot window
js/data/storydata.js  Part 9 story data: chapters, main quests, mission board, daily pool, discoveries, story events,
                      NPC storylines, endings, group missions (also loaded by the server)
js/managers/StoryManager.js  Chapters (ChapterManager role), story events, flags, story cards; owns the managers below
js/managers/RewardManager.js Every reward, paid once (saved ledger)
js/managers/DiscoveryManager.js Story discoveries, readable notes in the world, shared discoveries
js/managers/MissionManager.js Daily missions (seeded, reset, payout) and server-side group missions
js/managers/NPCStoryManager.js NPC story stages, memories and chapter lines
js/managers/EndingManager.js Ending requirements, Day-100 evaluation, final statistics
js/models/models9.js  Story notes, Keeper's Badge, Tidestone Shard, Beacon Core
js/ui/StoryUI.js      Journal STORY tab: overview, discoveries, NPC stories, missions, endings, story log
js/data/contentschema.js Part 10: content types, validation rules and the idempotent override applier (shared with the server); game/server settings schema
js/managers/ContentManager.js Applies admin-managed content and settings in the browser (live + cached)
admin/                Admin console (index.html, admin.css, admin.js), served at /admin/
server/social.js      Part 11: chat channels & history, private conversations, notifications, privacy, mutes, message reports, teams/clan permissions & activity
js/ui/ChatUI.js       Part 11: chat window (channels, history, conversations, nearby players, message reports)
js/ui/NotifyUI.js     Part 11: notification center (server + game notifications, preferences, HUD bell)
js/data/progressiondata.js   Part 12: XP values & caps, level curve & rewards, skills, achievements
js/managers/PlayerProgression.js  Part 12: XP / level / skill tree / achievement / reward / statistics / title managers
js/ui/ProgressionUI.js Part 12: progression window, HUD level chip, level-up & achievement popups
js/data/defensedata.js   Part 17: defensive pieces, levels, guards, raiders, loot & raid rules (shared with the server)
js/managers/DefenseManager.js   Part 17: security status, detection, guards, AI raids, raid reports
js/ui/DefenseUI.js   Part 17: Security window (Z) and raid loot window
js/data/climatedata.js   Part 16: weather types, island climates, seasons, transition rules, planner, natural events (shared with the server)
js/managers/SeasonManager.js   Part 16: season calendar and effects
js/ui/WeatherUI.js   Part 16: weather & season window and HUD weather panel
js/ui/MapUI.js, js/ui/MiniMapUI.js   Part 5 + Part 15: island map (zoom, pan, fog, clustering, markers, GPS, world/markers/exploration tabs) and mini-map
js/data/cosmeticdata.js   Part 14: cosmetics, emotes, decorations, seasons, collections, daily calendar, gem sources
js/managers/CosmeticSystem.js   Part 14: currency, cosmetics, equipment, store, collections, daily rewards, seasons, emotes
js/models/models10.js     Part 14: decoration models, tool re-skin
js/ui/StoreUI.js          Part 14: store & locker screen, collection, daily, season, wallet, emote wheel
js/data/settingsdata.js   Part 13: settings schema, graphics/performance presets, rebindable actions, touch layout
js/data/lang.js           Part 13: English + Bangla text (keys, source-text catalogue, patterns, item names)
js/managers/SettingsManager.js  Part 13: validation/migration, apply to every system, presets, device detection, perf monitor
js/managers/InputManager.js     Part 13: keyboard/mouse bindings, toggle actions, gamepad, touch input
js/managers/I18nManager.js      Part 13: localisation (t / tr), DOM translator, controlled English fallback
js/ui/SettingsUI.js       Part 13: settings window (sidebar, controls, remapping, apply/cancel/save/reset)
js/ui/TouchControls.js    Part 13: on-screen joystick & buttons, layout editor with HUD overlap check
js/ui/MiniMapUI.js        Part 13: mini-map
server/admin.js       Admin API: auth, roles, audit log, dashboard, players, moderation, reports, content, events, settings, analytics, backups
js/models/models5.js  Vehicle, part, island resource and exploration prop models
js/main.js            Entry point
server/server.js      Authoritative game server (Node, zero dependencies): HTTP + WebSocket,
                      accounts, social graph, clans, rooms, teams, chat, shared worlds, validation
```

## Known limitations
- **Online play needs the included server to be running** (`node server/server.js`). Internet play needs port forwarding or hosting. There are no accounts with passwords: the identity is tied to the browser's localStorage.
- In shared worlds, the time of day, weather and resource regrowth run on each client. Structure *durability* (damage/decay) is not synced; placement, removal, levels, doors and storage are.
- Your character, backpack and survival stats are saved on your own device. The server checks item IDs, amounts and permissions, but it trusts what your client says is in your backpack when you deposit, donate or offer a trade. There is no full server-side inventory.
- NPCs exist in single-player worlds and in shared worlds, but each client runs its own NPCs. NPC friendship and quests are personal.
- Island-to-island boat travel works only in single-player worlds (pending for shared worlds).
- Vehicle repairs in shared worlds are validated for permissions and value ranges. As with storage, the server trusts that your client really had the parts.
- In shared worlds the host's computer runs the wildlife AI. If the host disconnects, the creatures freeze for the other players until the host is back.
- Each player's clock runs separately in multiplayer, so night-only events are single-player only.
- On touch screens the game uses on-screen controls (Part 13). A keyboard, mouse or controller is still the most comfortable way to build, because placing pieces precisely needs aiming.
- Saves live in the browser's localStorage for this file's location. Clearing your browser data erases them.
- Farm animals in shared worlds rest on the server's own day/night clock, because each player's clock runs separately. Animal positions inside pens are cosmetic and differ slightly between players.
- In shared worlds a campfire under a cooking pot counts as lit until someone's client reports that it went out (campfire fuel is tracked by each client, as before).
- In shared worlds, items you leave inside a container you claimed stay there only until you leave the world (the container is marked looted for everyone).
- The backpack is still saved per player on their own device; the server validates gear, storage, trades and quest items but does not keep a copy of each player's bag.
- Animals cannot be bred; new animals come from Rosa. Predators do not attack farm animals.
- **Social (Part 11):** teams (and team chat) last while their members are connected — they are session groups, as before. Local chat is live only and not stored. There are no push notifications outside the game (e-mail or phone) and no voice chat.
- **Admin (Part 10):** player progress shown to admins is what each player's game reports (single-player progress is stored on the player's device, as before). There is no player account deletion (by design: player data is never deleted from the panel). Admin sign-in has no two-factor authentication (pending). For use over the internet, put the server behind HTTPS (a reverse proxy) so admin tokens are not sent in plain text.
- **Story (Part 9):** the story progresses by in-game days, so the 100-day story takes a long play time at the default day length (12 real minutes per day; adjustable in Settings). Group missions exist only in shared worlds. In shared worlds each player follows the main story on their own (only discoveries and group missions are shared), and the island-hopping main quests need single-player boat travel (see above).
- **Store & cosmetics (Part 14):**
  - The economy is client-side, like the rest of single-player progress. The server re-checks level, achievement, emote, decoration and paint ownership, but it can't re-check store purchases, statistic-based unlocks, NPC gifts or season rewards; those are self-reported. A fully server-held currency is pending.
  - Locally, any condition-based item whose condition isn't met is dropped on load.
  - There are no fishing tools in the game, so there are no fishing-rod skins.
  - Cosmetic icons for clothing are emoji; decorations and tool skins use rendered 3D icons.
  - Item names and descriptions of cosmetics are English in the Bangla interface (pending translation).
  - Building paint is a tint over the existing model, not new textures.
- **Settings (Part 13):** VSync can't be switched off in a browser (shown as always on), and texture quality doesn't apply (no texture images). Anti-aliasing changes after a reload. Fullscreen needs a click, so a saved fullscreen setting takes effect on your first click. Bangla covers the interface, items and common messages; quest, story and dialogue text is still English (pending translation). Bangla text uses the device's Bengali font (Windows: Nirmala UI; Android/macOS/iOS include one). Controller support needs a browser that exposes the standard gamepad layout. Touch controls are tested in mobile emulation, not yet on a physical phone. There are no voice-over subtitles, because the game has no voice-over.
- **Progression (Part 12):** skills can't be reset or respecced yet (pending). Like other progress, a player's level, XP and achievements are worked out by their own game and reported to the server. The server checks ids, the level cap, titles and the multiplayer achievements, but it can't re-check single-player achievements.
- The art style is stylised low-poly built from procedural models, with no external art files.
