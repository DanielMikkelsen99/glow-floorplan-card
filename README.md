<p align="center">
  <img src="https://raw.githubusercontent.com/DanielMikkelsen99/glow-floorplan-card/main/images/logo.svg" alt="Glow Floorplan Card logo" width="120">
</p>

<h1 align="center">Glow Floorplan Card</h1>

<p align="center">
  <b>Your Home Assistant floor plan, lit by your real lamps.</b><br>
  2D and 3D · turn and zoom · real light and sunlight · drag-and-drop editor · no dependencies
</p>

<p align="center">
  <a href="https://github.com/DanielMikkelsen99/glow-floorplan-card/releases"><img src="https://img.shields.io/github/v/release/DanielMikkelsen99/glow-floorplan-card?style=flat-square" alt="Release"></a>
  <a href="https://hacs.xyz"><img src="https://img.shields.io/badge/HACS-Custom-41BDF5?style=flat-square" alt="HACS"></a>
  <img src="https://img.shields.io/github/license/DanielMikkelsen99/glow-floorplan-card?style=flat-square" alt="License">
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/DanielMikkelsen99/glow-floorplan-card/main/images/demo.gif" alt="The 3D view turning at night with every room lit in its lamps' colours, then by day with sunlight through the windows" width="500">
</p>

<p align="center">
  <a href="https://danielmikkelsen99.github.io/glow-floorplan-card/demo/"><b>▶ Try the live demo</b></a> – the real card in your browser, nothing to install
</p>

A floor plan card for Home Assistant where every room **glows in the real colour and brightness of its lamps**, rooms **pulse on motion**, robots show a **status ring**, and the plan switches between **day and night** with the sun. Everything is edited with **drag and drop** in the dashboard editor.

### Highlights

- **Real light.** Each lamp glows around itself in its real colour, brightest at the lamp and fading out, while the rest of the room stays dark. Furniture in the glow casts a soft shadow away from the lamp, and in 3D the walls and furniture catch the light. Light never leaks through a wall.
- **2D with depth.** The 2D plan is seen through a camera straight above the middle of the home: walls show their tops and inner sides and furniture stands up, like a photo from the ceiling. `perspective_2d: false` gives the flat plan.
- **Real sun.** By day, shadows fall where the sun really is (`sun.sun`), and sunlight shines through your windows onto the floor.
- **Turn and zoom.** Drag sideways to turn the house, pinch (or Ctrl + scroll) to zoom, twist with two fingers. A vertical swipe still scrolls the page.
- **2D and 3D** with real furniture, doors and windows, stairs, floors and materials.
- **Several floors** and one plan shared across dashboards.
- **Timeline.** Scroll back through the last 24 hours: replay the home on the plan, read what happened, see where people moved and where the robot drove.
- **One JavaScript file**, no helper sensors, no build step.

![Glow Floorplan Card: 2D and 3D, by day and at night](https://raw.githubusercontent.com/DanielMikkelsen99/glow-floorplan-card/main/images/preview-1.10.png)

**Dansk brugerguide:** [GUIDE.da.md](GUIDE.da.md)

- No dependencies, no build step: one JavaScript file.
- No helper sensors: colour and brightness are read straight from each light.
- A lamp lights up the room it stands in. Drag it to another room and the glow follows.
- One layout, many dashboards: a second card can borrow the layout from another dashboard (`layout_from`).

## Installation

[![Open your Home Assistant instance and open this repository in the Home Assistant Community Store.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=DanielMikkelsen99&repository=glow-floorplan-card&category=plugin)

### Marketplace / HACS (custom repository)

1. Open **Marketplace** (HACS) → ⋮ → **Custom repositories**.
2. Add `https://github.com/DanielMikkelsen99/glow-floorplan-card` with type **Dashboard**.
3. Install **Glow Floorplan Card** and reload the browser.

### Manual

Copy `glow-floorplan-card.js` to `config/www/` and add it as a dashboard resource (`/local/glow-floorplan-card.js`, type *JavaScript module*).

## Getting started

Add a card, search for **Glow Floorplan Card**, and use the visual editor:

- **Enheder (Devices):** drag icons into place, click one to change entity, icon or tap action. **+ Måling** adds a value chip (for example a temperature).
- **Rum (Rooms):** click a room and drag its corners; the blue dot moves the name. Add or remove corners for L-shaped rooms.
- **Kortindstillinger (Card settings):** size of the canvas, theme, glow strength and a motion preview.

The code editor works too; everything is plain YAML.

## Configuration

```yaml
type: custom:glow-floorplan-card
size: [850, 1250]            # canvas units (width, height)
theme: auto                  # auto (follows sun.sun) | day | night
glow_strength: 1             # 0–1.5
glow_radius: 95              # size of the glow around a lamp (grows with brightness)
light_shadows: true          # furniture in a lamp's glow casts a shadow away from it
perspective_2d: true         # 2D seen from a camera above the middle; false = flat plan
perspective_distance: 1.7    # camera height (× plan size); lower = more pronounced walls
floor_default: auto          # auto | none | carpet | tiles | klinker | wood | herringbone | laminate
rooms:
  - name: Living room
    points: [[260, 525], [597, 525], [597, 910], [260, 910]]
    label: [430, 880]        # optional position of the name
    motion:                  # the whole room pulses while any is on
      - binary_sensor.living_room_motion
    entity: light.living_room   # optional: tap the room to toggle it
openings:                    # optional: remove a wall between two rooms
  - line: [272, 525, 584, 525]
devices:
  - entity: light.table_lamp
    x: 440
    y: 755
    icon: mdi:ceiling-light
  - entity: switch.kids_lamp
    x: 242
    y: 105
    icon: mdi:airplane
    glow: true               # non-light entities can glow too
    glow_color: [255, 190, 120]
  - entity: vacuum.robot
    x: 215
    y: 660
    tap_action:
      action: navigate
      navigation_path: /dashboard/vacuum
  - entity: sensor.living_room_temperature
    type: label
    x: 480
    y: 585
```

### Editor

<img src="https://raw.githubusercontent.com/DanielMikkelsen99/glow-floorplan-card/main/images/editor.png" alt="The editor with a door selected: turn 90°, flip hinge or swing, change it to an opening" width="420">

The editor has five tabs:

- **Enheder (Devices):** drag icons; click to edit.
- **Rum (Rooms):** drag a whole room (the icons inside move with it) or its corners. Corners snap horizontally and vertically to their neighbours and to other rooms, with guide lines. Hold **Alt** to move freely.
- **Åbninger (Openings):** drag the ends of an opening (they snap to walls and to 90°) or the dot in the middle to move it.
- **Møbler (Furniture):** pick a piece from the list, drag it into place (it snaps against walls), resize from the blue dot and rotate in 90° steps.
- **Døre & vinduer (Doors & windows):** draw doors and windows in the walls. The orange end is the hinge. Flip the hinge or the swing side with one click, choose one or two leaves, and link a sensor. **↻ Drej 90°** turns a door, window or opening a quarter turn about its middle. Set the type to **Åbning (uden dør)** to turn a door into a plain gap in the wall, and use **Gør til dør** on an opening to go back.

**Copy and paste:** on a computer, select anything on the plan (a device, room, opening, door, window or piece of furniture) and press **Ctrl+C**, then **Ctrl+V** to paste a copy next to it (**⌘C / ⌘V** on a Mac). Paste again for more copies, each a step further on. You can also switch floor before pasting. Copy and paste inside text fields work as usual.

### Rooms

| Key | Description |
|---|---|
| `name` | Name shown in the room |
| `points` | Polygon corners `[x, y]` in canvas units |
| `label` | Position of the name (defaults to the centre) |
| `show_name` | `false` hides the name (or `show_names: false` on the card hides all) |
| `motion` | Motion sensors; the room pulses while one is on |
| `lights` | Extra lights that glow from the room centre (lamps placed as devices are picked up automatically) |
| `entity`, `tap_action`, `hold_action` | Make the room itself tappable |
| `tap_devices` | `false` makes a tap use only `entity` instead of every light in the room |
| `floor_color` | A colour of your own for the floor, e.g. `"#5a6b4a"`: boards, tiles and veins keep their pattern. With `floor: none` a plain floor in that colour |
| `floor` | Floor material: `carpet` (gulvtæppe), `tiles` (fliser), `klinker`, `wood` (plank floor), `herringbone` (sildeben), `laminate`, `greyoak` (grey oak planks), `marble` (dark marble), `slate`, `stone_light`, `terrazzo`, `carpet_dark`, or `none` for a plain floor. Boards have their own shade, grain and staggered joints; tiles have grout. Without `floor`, bathrooms, toilets and utility rooms (by name: bad, wc, toilet, bryggers, vaskerum …) get tiles and every other room a plank floor; change that with `floor_default` (`none` keeps the old plain floors). Pick it under **Gulv** in the room editor |

**Tapping a room** switches all its lights as one: if any is on, all go off; otherwise all go on. The lights are the room's own `entity` (if it is a light or switch), its `lights`, and every device that glows (lights, and anything with `glow: true`) whose icon stands inside the room. Move a lamp's icon to another room and it is switched with that room from then on. A room with its own `tap_action` keeps that action. Holding a room opens its entity, or its first light.

### Devices

| Key | Description |
|---|---|
| `entity` | Any entity |
| `x`, `y` | Position in canvas units |
| `type` | `icon` (default) or `label` (shows the state as a chip) |
| `icon` | Overrides the icon |
| `size` | Icon size in px |
| `glow` | `true`/`false`; lights glow by default |
| `glow_color` | `[r, g, b]` for entities without colour |
| `color` | Fixed icon colour |
| `ring_states` | States that show a pulsing ring (vacuums and mowers have sensible defaults) |
| `remaining` | Remaining-time, finish-time or progress sensor of an appliance; found on the same device when left out. Shows a circle that fills up and the time left. Smart plugs report none |
| `ring` | Doorbell event entities (found on the same device when left out). A ring makes the bell and the door next to it pulse, and the kiosk shows the camera for 30 s or until tapped |
| `tap_action`, `hold_action`, `double_tap_action` | Standard Home Assistant actions |
| `attribute`, `prefix`, `suffix`, `decimals` | For labels |
| `entity2` | Label: a second value in the same reading, e.g. humidity next to the temperature |

Lights glow inside the room they stand in. Lights outside every room (outdoor lamps) get a soft halo.

### Doors and windows

```yaml
doors:
  - type: door                 # door | window
    line: [100, 760, 100, 840] # first point is the hinge
    swing: -1                  # 1 (default) or -1: which side of the wall it opens to; 0 = fixed window
    leaves: 2                  # optional: double door / window
    sensor: binary_sensor.front_door  # optional
```

Without a sensor a door is drawn closed with a dashed arc that shows how it opens. With a sensor the leaf swings open (in orange) while the sensor reports open; tapping it opens the sensor's details.

### Furniture

```yaml
furniture:
  - type: double_bed     # single_bed, double_bed, sofa_2, sofa_3, sofa_corner, armchair,
    x: 362               # dining_table, coffee_table, dresser, cabinet, toilet, shower,
    y: 125               # kitchen_counter, nightstand, bathtub, sink, bookshelf, crib, plant, rug,
                         # shower_cabin, washbasin, counter, kitchen_island, bar_stool, fridge,
                         # tv_bench, floor_lamp, side_table, bench, desk_simple, office_chair
    w: 150               # optional, defaults per type
    h: 165
    rotation: 90         # degrees, about the centre
    height: 45           # optional: another height in 3D
```

**Colours:** `color: "#2b2b2d"` paints a piece and `color2` its wood parts or worktop (on beds: bedding and frame). Pick them in the furniture editor; ✕ goes back to the default colour.

**Options:** pick these in the furniture editor too. Positions run from 0 (left) to 1 (right), seen from the front.

| Piece | Key | |
|---|---|---|
| `bookshelf` | `books` | `files` for ring binders, `false` for empty shelves |
| `counter`, `kitchen_island` | `hob`, `sink` | position of a hob or sink in the worktop |
| `desk` | `screens` | positions, e.g. `[0.3, 0.7]`; `[]` for none |
| `desk` | `printer`, `hutch` | position of a printer; `true` for a shelf on top |
| `tv_bench` | `media_wall` | `true` for shelves around a screen |
| `washing_machine`, `dryer` | `color2` | puts the machine under a worktop in that colour |
| `sink`, `bathtub` | `color2`, `color` | a basin on a wooden cabinet; a coloured bath panel |

`nightstand` (natbord with a small lamp), `bathtub`, `sink` (washbasin on a cabinet), `bookshelf` (shelves full of books), `crib` (tremmeseng with bars), `plant` (potted plant with leaves) and `rug` (lies flat on the floor under the other furniture; never moved by `avoid_overlap`).

Bathroom and kitchen: `toilet` (cistern, bowl and seat in 3D), `shower` (a tray with a shower head) and `shower_cabin` (glass walls on the front and right side), `washbasin` (wall-hung), `counter` (a plain worktop with cupboard fronts, no sink or hob), `kitchen_island` (the worktop overhangs the front, so `bar_stool`s fit under it) and `fridge` (tall). Living and work: `tv_bench`, `floor_lamp`, `side_table`, `bench`, `desk_simple` (a desk without a chair), `office_chair` and `multigym` (a power rack with bar and weight stack).

More types: `stairs` (stairs going up: an arrow pointing up, real steps in 3D), `stairs_down` (stairs going down: an opening in the floor with steps that sink into it in 3D), `washing_machine`, `dryer`, `desk` (with an office chair).

`tv` is a TV: a thin dark panel with the screen facing the front (y = h before rotation). Give it an `entity` and it sends a soft white cone of light across the floor in front of it while that entity uses more than standby: a power sensor above `threshold` watts (default 5), or a media player or switch that is on. In 3D the screen lights up too. Set both under **Enhed** and **Standby under** in the furniture editor.

```yaml
furniture:
  - type: tv
    x: 430
    y: 845
    rotation: 180
    entity: sensor.fjernsyn_power
    threshold: 5
```

The TV light flickers a little while the TV is on, and a warm tint comes and goes, as if something is playing (off with the system setting *reduce motion*).

#### Lamps and LED strips

Lamps can be placed as furniture instead of as icons. Give one a `light` and it is drawn as the real fixture, and the light comes from it: out of the bottom of a ceiling lamp, out of the top and bottom of a floor or table lamp. Tap it on the dashboard to switch it on or off; hold for details (`tap_action` / `hold_action` work as on devices). A room tap switches its lamps too.

| Type | Lamp | Light |
|------|------|-------|
| `ceiling_flush` | Ceiling lamp, flat against the ceiling | wide and soft, downwards |
| `spot` | Recessed spot | narrow pool with a crisp edge |
| `spot_rail` | Track with spots (one spot per ~30 units of width) | a narrow pool per spot |
| `pendant_dome` | Dome pendant | downwards |
| `pendant_globe` | Opal globe pendant | all around |
| `pendant_cluster` | Cluster of small pendants (one per ~30 units) | downwards from each |
| `floor_lamp` | Floor lamp | up and down |
| `table_lamp` | Table lamp; stands on the furniture under it | up and down onto the table top |
| `pendant_bar` | Rod with several shades (one per ~38 units) | downwards from each |

Lamps are drawn solid, with shading, and glow from inside when they are on. Choose the shade with `shade` and its colour with `finish`:

| `shade` | Look | When on |
|---------|------|---------|
| `smooth` | Painted metal | bright rim where the light leaves |
| `opal` | Opal glass | glows all over |
| `fabric` | Fabric / linen | glows softly through |
| `paper` | Ribbed rice paper | glows through, ribs show |
| `woven` | Rattan / bamboo weave | bulb shines between the fibres |
| `slats` | Wooden slats | bulb shines between the slats |

`finish`: `white`, `black`, `grey`, `brass`, `wood`, `natural`. Defaults: globes and flush lamps opal, floor and table lamps fabric, other pendants smooth; woven is natural and slats are wood unless you pick a finish. Clusters and rods with opal, paper or slats use globes, otherwise domes.

A `nightstand` with a `light` lights its own small lamp. Pendants hang at `hang` (bottom above the floor, default 140 ≈ 1.7 m); ceiling lamps sit at `ceiling_height` (default 190). The turnable 3D view cuts its walls low, so lamps there hang just above the wall tops (`ceiling_height_3d`, default wall height + 35).

Any other piece with a `light` gets an **LED strip at its foot**: a bright line along the bottom edge and a soft wash of its colour on the floor. Pieces that stand against a wall (kitchen counters, dressers, cabinets, TV benches …) light only their front; others (kitchen island, beds, sofas …) light all round. Choose yourself with `light_sides: front`, `all`, `back` or a list such as `front,left,right`.

```yaml
furniture:
  - type: pendant_cluster
    x: 398
    y: 413
    light: light.spisebord
  - type: spot_rail
    x: 300
    y: 960
    w: 160
    light: light.kokken_spots
  - type: kitchen_island
    x: 300
    y: 990
    light: light.led_koekkenoe
```

In the editor the furniture list is grouped (**Lamper & lys** first, then furniture by room) and has a search field; Enter adds the first match.

For `stairs_down` the top step is at the back of the piece (y = 0 before rotation), and the arrow points down the stairs. Optional keys: `depth` (how far the stairwell goes down in 3D, default 110) and `railing: false` to leave out the glass railing.

Furniture is drawn like an architect's plan in 2D and built from parts in 3D; only TVs, lamps and LED strips react to their entities.

### Furniture in 3D

In 3D the furniture is built from real parts instead of plain boxes: sofas and armchairs get a backrest, armrests, cushions and feet; beds a headboard, mattress, pillows and duvet; tables a top on legs, and the dining table real chairs with backrests; the desk a monitor and an office chair; dressers and cabinets drawer and door fronts. Fabric and wood have a light texture.

On the dashboard, furniture that reaches into a wall or into another piece is moved the shortest way out (at most 80 units), so nothing sticks through walls or other furniture in 2D or 3D. The editor still shows the positions exactly as saved. Turn it off with `avoid_overlap: false`.

### Depth and shadows

![3D close-up: soft shadows, darker floor along the walls and stairs going down](https://raw.githubusercontent.com/DanielMikkelsen99/glow-floorplan-card/main/images/depth.png)

Floors darken softly towards the walls (ambient occlusion), and walls and furniture cast soft shadows on the floor, so the plan reads as a model rather than a flat drawing. In 3D the sides of walls and furniture also get lighter at the top and darker towards the floor. In 2D, and in 3D at night, light comes from the upper left; in 3D by day the shadows follow the sun (see above). Turn it all off with:

```yaml
shading: false
```

### 3D view

A **2D / 3D** switch sits in a row above the plan (never over it); the choice is remembered per browser. The 3D view shows the home from above at an angle, like a dollhouse in a game: low walls with doors and windows cut out, furniture as blocks, and the floors still glowing in the colour of the lamps.

```yaml
view: 3d                 # default view (2d if omitted)
view_toggle: true        # false hides the switch
view_3d:
  angle: 30              # starting rotation in degrees
  tilt: 0.58             # 0.3 (steep side view) … 0.9 (almost from above)
  wall_height: 70
  interactive: true      # false: no turning or zooming
```

### Turn and zoom

In 3D, drag the plan sideways (finger or mouse) to turn the house all the way round. Pinch with two fingers to zoom in on a room and move them to pan; twist them to turn. Once zoomed in, one finger (or the mouse) moves the plan; hold Shift while dragging to turn it. On a computer, Ctrl + scroll wheel (or a trackpad pinch) zooms. When not zoomed in, a vertical swipe still scrolls the dashboard, and a tap right after turning does not switch anything.

The angle is remembered per dashboard in that browser. **⟲** next to the 2D/3D switch goes back to the configured angle and no zoom.

### Real light and sun

In 3D each lamp lights more than the floor: the walls and furniture of its own room catch its colour, brightest close to the lamp and on surfaces that face it, and the light stops at the walls.

By day the shadows of walls and furniture follow the real sun from `sun.sun` (its azimuth and elevation): long in the morning and evening, short at midday. Where the sun shines on a window, a patch of warm sunlight falls through it onto the floor of that room.

```yaml
north: 0           # which way north is on your plan, degrees clockwise from up
sun: true          # false: fixed shadows from the upper left, no sunlight
light_3d: true     # false: lamps light only the floor
```

Set `north` once so the sun comes from the right side: if north on your plan points to the right, use `90`; to the bottom, `180`; to the left, `270`.

Once `north` is set, a small compass in the lower left corner of the plan shows where north is (in 3D it turns with the house). `compass: false` hides it; `compass: true` shows it even without `north`.

### Robots

Vacuums and mowers pulse green while they work and red on error (`ring_color`, `error_color` to change).

#### Live robot position

With the [Glow Vacuum Map](https://github.com/DanielMikkelsen99/glow-vacuum-map) integration the vacuum icon follows the robot around the plan, with a short trail of where it just drove. Nothing to set up: the card finds the map's position sensor from the vacuum entity and lines the robot's map up with the plan by matching room names (the robot's "Kitchen" is your "Køkken"; English, Danish, Swedish, German and Dutch names are understood). It needs at least two rooms with matching names.

```yaml
- entity: vacuum.robot
  icon: mdi:robot-vacuum
  x: 230            # where it is drawn when there is no live position
  y: 645
  room_map:         # optional: robot room name -> plan room name
    "Room 21": Spisestue
  trail: false      # optional: no trail
  # track: sensor.robot_map_position   # optional: pick the sensor yourself, or false to switch off
  # calibration:                       # optional: exact point pairs [robot_x_mm, robot_y_mm, plan_x, plan_y]
  #   points: [[2160, 1613, 428, 760], [660, 2213, 483, 624]]
```

### Timeline: the last 24 hours

The clock button above the plan opens a slider over the last 24 hours. Drag it (or press play) and the plan shows the home as it was at that moment: lights, doors, motion, robots and appliances. The end of the slider is live again. Nothing to set up: the card reads Home Assistant's own history for the entities already on the plan, and only when the timeline is opened.

- **Events:** a list of what happened (lights on and off, doors and windows opened, robots, appliances, doorbell, devices that went unavailable), newest first, with small marks on the slider. Tap one to jump there.
- **Heat map:** each room is coloured by how often its motion sensors went on in the last 24 hours.
- **Robot routes:** where the robots drove, one line per run, with its start time. This needs positions in the history: from the position sensor's `runs` attribute (`[{start, end, points: [[x, y, t], ...]}]`, times in Unix seconds), or from recorded `x`/`y` attributes. The button only appears when there is a route to show.

The timeline is never shown in the card editor or to guests in the kiosk. To remove it:

```yaml
timeline: false
```

### Floors

```yaml
default_floor: Stueetage
floors:
  - name: Kælder
    rooms: [...]
    devices: [...]
  - name: Stueetage
    rooms: [...]
    devices: [...]
    doors: [...]
    furniture: [...]
```

The card always opens on `default_floor` (pick it with **★ Standard** in the editor); add `remember_floor: true` to reopen the floor that was used last instead. With more than one floor the card shows floor buttons above the plan; a dot shows lights (yellow) or motion (blue) on another floor. In the editor, pick a floor, rename it, move it left/right, add or delete floors. A single plan without `floors` keeps working unchanged.

### Quick panel: control everything from the plan

Hold a lamp, a device or a room for half a second and a small panel opens right on the plan (a `hold_action` you set yourself still wins):

- **Lamps:** on/off, brightness, colour temperature and a few colours.
- **Switches, fans, plugs:** on/off. **Covers:** position, tilt, open/stop/close. **Climate:** target temperature ±. **Media:** previous/play/next and volume. **Vacuums and mowers:** start, pause, home. **Scenes and scripts:** run.
- **Rooms:** all the room's lights at once, every other device in the room as a chip (tap for its own controls) and, with Glow Vacuum Map 0.4+, **Støvsug / Mop / Begge** for the room or **+ Vælg flere rum** to pick several rooms on the plan first.
- **Detaljer** opens Home Assistant's own dialog. A tap outside closes the panel.

### Cameras

A `camera.*` device shows a soft cone for what it sees: `direction` (degrees, 0 = up, 90 = right), `fov_angle` (default 90) and `fov_range` (default 220); `fov: false` hides it. A tap shows the live picture over the plan.

### Outside: wall lamps, garage door, cars and blinds

- **Outdoor wall lamps** (`wall_updown`, `wall_lantern`): place them against the outside of a wall, back to the wall. With a `light` they light the ground in front of the house (never inside it) and wash the wall up and down (op/ned) or down (lantern). Tap toggles, hold for details. `mount` sets the height on the wall.
- **Garage door**: a door of `type: garage` in a wall, with `entity: cover.garageport` (or a switch). It shows how far it is open (`current_position`), the open part lying under the ceiling inside. Tap opens/closes, hold for details.
- **Cars** (`car_sedan`, `car_wagon`, `car_suv`) with `color` (`white`, `black`, `silver`, `grey`, `blue`, `red`, `green`, `sand`). `entity` (device_tracker, person or binary_sensor) shows the car when it is home and a dashed parking space when it is away; `charging` lights the charge port green while it charges.
- **Blinds** on windows: `blind: roller` or `blind: venetian` with `cover: cover.xxx`. They show how far they are down (`current_position`, venetian slats also `current_tilt_position`) and the sunlight through the window shrinks or dims with them.

```yaml
doors:
  - type: garage
    line: [540, 400, 720, 400]
    entity: cover.garageport
  - type: window
    line: [180, 400, 280, 400]
    blind: roller
    cover: cover.stue_rullegardin
furniture:
  - type: wall_lantern
    x: 452
    y: 412
    light: light.hoveddor
  - type: car_suv
    x: 560
    y: 470
    rotation: 90
    color: blue
    entity: device_tracker.bil
    charging: binary_sensor.bil_lader
```

### Electric cars: battery, range and a menu

A car shows its **battery %, range and ⚡ while charging** right on the plan. Hold the car for its menu: battery bar, range, charging state, **cabin temperature**, **climate** (− set point + and start/stop), **defrost** and the car's locks and hatches. The entities are found by themselves on the car's own device (from its `entity`/`charging`); set `battery`, `range`, `climate`, `cabin`, `defrost` or `controls` to choose them yourself, or `auto: false` to switch the search off.

### Heating and cooling

- **Radiators** (`radiator`) and **air conditioners** (`air_conditioner`, a wall unit high up) under *Varme & køling*, with `entity: climate.xxx`. A radiator glows warm while it heats; an air conditioner blows blue air while it cools (red while it heats). Hold for − set point + in steps of 0.5 °C (several taps add up and are sent once) and the hvac modes.
- **Ducted air conditioning**: `ac_grille` is the grille in the ceiling, with the same airflow as the wall unit. `ac_panel` is its controller on the wall: the screen shows the set temperature (the room's when off) and lights up blue while cooling, orange while heating. Give both the same `entity`; a tap on either opens it.
- **Heat source of a room**: `heating: climate.xxx` on a room tints the floor warm while it heats. In the editor the field (*Varmekilde*) only shows when the room has a radiator, air conditioner or floor heating (placed in it, or in its area), and lists those. Holding the room shows a − / + row for its heat source and for every radiator, air conditioner and climate device in it.
- A **wood stove** (`wood_stove`, *Brændeovn*) with `entity:` a temperature sensor (burning above `threshold`, default 45 °C), a switch or a thermostat shows fire in its door and warms the floor in front while it burns.

### Readings in colour

`readings: color` (*Kortindstillinger → Målinger*) tints each room's floor by its temperature: blue when cold, green around 20–23 °C, orange to red when warm. The temperature comes from a reading placed in the room (or the current temperature of its heat source), and the readings shrink to small text such as `22,4° · 61%`. A reading can show two entities (`entity2`). Holding a room lists its readings at the top of the card; tap one for its history.

### Waste bins

Under *Affald*: `bin_black`, `bin_green`, `bin_blue` (wheelie bins with a black, green or blue lid) and `bin_red` (a red box for hazardous waste). `entity:` is a sensor with the days to the next pickup (or its date, or a calendar). The bin glows from 17:00 the day before until 12:00 on the day, and the kiosk's "Lige nu" says which bin goes out.

### Garden and terrace

Under *Have & terrasse*: `garden_table` (with chairs), `garden_lounge`, `sun_lounger`, `parasol`, and three live pieces:

- `patio_heater` with `light: switch.xxx` glows warm around itself while on; tap toggles it.
- `awning` with `entity: cover.xxx`: put the long back edge against the outside of a wall. It is drawn as far out as the awning is (from `current_position`), in 3D sloping out from high on the wall; tap runs it out or in.
- `sprinkler` with `entity: switch.xxx` or `valve.xxx`: its circle is the watered area; water sprays while it runs; tap toggles it.

### 3D walls and floor-to-ceiling windows

- In 3D a **Lav / Halv / Fuld** switch next to 2D/3D sets the wall height: a low edge, half height or to the ceiling. The choice is remembered per browser; `view_3d: { walls: full | low }` is the starting value and `wall_toggle: false` hides the switch. The 2D view is unchanged.
- Full walls are as high as a real room on your plan's scale (read off the width of the doors, or `ceiling_height`). Windows then have a sill and wall above them, and doors a lintel.
- A window with `full: true` (*Gulv til loft*) has no sill: glass, sunlight and blind go all the way down to the floor.

### Music: drag it to another speaker

A speaker that is playing and can be grouped (Sonos and other players with grouping) gets a small note. Drag the note onto another speaker on the plan: the other speaker joins, the first one leaves, and the music carries on there.

### Rooms linked to Home Assistant areas

A room belongs to the area with the same name (or the one chosen under *Område*). The room panel in the editor lists the area's devices that are not on the plan yet: **+** puts one in the room, **Bevægelse** makes a motion sensor the room's motion, **Tilføj alle** takes them all. In the *Rum* tab, **+ Enheder fra områder** fills every room in one go. Hidden and configuration entities, batteries and the like are left out.

### Language

The card and its editor speak Danish and English. By default they follow the user's language in Home Assistant (Danish → Danish, anything else → English); `language: da` or `language: en` (*Kortindstillinger → Sprog*) fixes it. Names from Home Assistant (rooms, devices, areas) are shown as they are.

### Kiosk view and guest mode

For a wall tablet. `kiosk: true` turns the card into a full-screen kiosk when the dashboard address ends with `?kiosk` (other devices see the normal card); `kiosk: always` does it everywhere (for a dashboard of its own). Home Assistant's sidebar and header are hidden. Beside the plan: clock, date and weather, floor buttons, **scenes** (`kiosk_scenes`), **"Lige nu"** (lights on with a switch-off button, open doors and windows, robots running, music playing, and `kiosk_status` entities) and the alarm (`kiosk_alarm`, the first one by default; `kiosk_alarm_mode: view` shows it without the arm/disarm button, `off` hides it). In the editor, scenes, alerts and "Lige nu" are chips: × removes one, the field adds one. `kiosk_alerts` (e.g. water leak, smoke) fill the screen until tapped away. After `kiosk_idle` seconds (60) it returns to the overview; at night it dims (`kiosk_dim: false` to turn off). Hold the clock for 3 seconds to leave the kiosk.

**Guest mode** limits what can be used in the kiosk while `guest_entity` (an input_boolean or switch) is on. The lock button in the kiosk turns it on and off and asks for a PIN (`guest_pin_hash`, set in the editor; only a hash is stored). `guest_allow` lists what guests may use (default lights, music/TV, heating, covers, fans and scenes; also `script`, `switch`, `vacuum`, `lock`, `garage`, `camera`). Guests get no *Detaljer* and cannot use the alarm. Other devices and dashboards are not affected.

```yaml
kiosk: true
kiosk_scenes: [scene.godmorgen, scene.film, scene.godnat]
kiosk_alerts: [binary_sensor.vandlaek]
guest_entity: input_boolean.gaester
```

### Build a floor from your vacuum map

With [Glow Vacuum Map](https://github.com/DanielMikkelsen99/glow-vacuum-map) installed, an empty floor in the editor shows **Byg etagen fra støvsugerkort**: it builds the floor's rooms from the rooms on your robot vacuum's map, in real size (1 unit = 12 mm), so furniture fits. Where the map's room frames overlap, the smallest room gets the area and bigger rooms become L shapes, so nothing overlaps. Pick a turn (0/90/180/270°) and mirror to match your own drawing; the canvas grows when the home does not fit. As long as the floor holds only the built rooms, **Byg igen** rebuilds it with another turn. The rooms keep the vacuum's names (and a `vacuum_room` id), so the robot's live position finds them straight away; adjust the walls under **Rum** afterwards.

### Same plan on several dashboards

```yaml
type: custom:glow-floorplan-card
layout_from: dashboard-home   # url path of the dashboard that holds the plan
```

The card reads the first Glow Floorplan Card on that dashboard that does not itself use `layout_from`. Edit the plan there; every copy follows.

Card-level settings written next to `layout_from` override the shared plan for that copy only, for example a small version on a front page without room names:

```yaml
type: custom:glow-floorplan-card
layout_from: dashboard-home
show_names: false   # hide every room name in this copy
view: 2d
```

## Development

Open `test/harness.html` in a browser, or run the Playwright test:

```bash
node test/run.js
```

`node test/demo-gif.js` renders the demo GIF (needs ffmpeg), `python3 test/logo.py` the logo.

## License

MIT
