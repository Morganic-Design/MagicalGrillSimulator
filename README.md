# Magical Grill Simulator

A cute grilling game for browsers (phone, tablet, PC) and Android. Works in portrait and landscape.

**Play online:** https://claude.ai/artifact/7pbJryKb2Ljpb1BxDdPwC4 (the latest web version; it opens for anyone the page has been shared with on claude.ai).

## Folders
- `web/` — the game itself (HTML5 canvas). Open `web/index.html` through any web server to play in a browser.
- `android/` — Android Studio / Gradle project that wraps `web/` in a full-screen WebView. The web files are copied into the APK at build time, so edit the game only in `web/`.
- `keystore/` — release signing key (`magical-grill-release.jks`) and its passwords (`keystore.properties`). Back this folder up. Every future update of the Android app must be signed with this same key, or it will not install over the old version.

## Run in a browser
```
cd web
python3 -m http.server 8000
```
Then open http://localhost:8000. Music needs a web server; opening the file directly skips music.

## Build the Android APK
Needs JDK 17+ and the Android SDK (platform 35, build-tools 35.0.0).
```
cd android
echo "sdk.dir=/path/to/Android/sdk" > local.properties
./gradlew assembleRelease
```
The signed APK lands in `android/app/build/outputs/apk/release/app-release.apk`.
Raise `versionCode` (whole number, +1 each release) and `versionName` in `android/app/build.gradle` for each new release. Version names use the format vX.Y.Z (e.g. v0.1.11): each part counts 0–999 with no leading zeros, and rolls over into the part to its left after 999 (v0.1.999 → v0.2.0). Release files are named "Magical Grill Simulator vX.Y.Z".

## Fonts
The game asks for Sofia Pro (Adobe Fonts) and falls back to a rounded system font. To use Sofia Pro on the web, create a web project on fonts.adobe.com with Sofia Pro Black and Bold, then uncomment the Typekit line in `web/index.html` and add your project ID. (Adobe Fonts web projects only load online.)

## Music loop points
| Order | Track | BPM | From level | File | Loop start | Loop end |
|---|---|---|---|---|---|---|
| 1 | Spatula Serenade | ≈82 | menu, 1 | assets/music_spatula_serenade.mp3 | 62.136 s | 155.806 s |
| 2 | Spatula Speed Run | ≈120 | 6 | assets/music_spatula_speed_run.mp3 | 77.102 s | 141.102 s |
| 3 | Triple Patty Overload | ≈150 | 12 | assets/music_triple_patty.mp3 | 43.329 s | 136.928 s |
| 4 | Double Cheeseburger Spell | ≈150 | 18 | assets/music_double_cheeseburger.mp3 | 53.708 s | 130.509 s |
| 5 | The Great Soufflé Collapse | ≈150 | 24 | assets/music_great_souffle.mp3 | 44.907 s | 147.307 s |

The intro plays once, then the section between the loop points repeats. Set in `MUSIC` at the top of `web/js/game.js` (`from` is the 0-based level). Only the current and next song are decoded at a time to save memory.

## Browser version
- Build it with `./make_browser.sh "<output>.zip"`. It embeds all the music tracks in `js/music-data.js`, so the game (with music) works when `index.html` is opened straight from a folder, no web server needed.

## How to play
- Money buys ingredients (price tags on the shelf; plates are free). You start with $25. Customers pay for each order they're happy with, plus a tip for quality and speed. Stars are your score.
- You have 3 hearts. A failed or burnt order costs a heart and earns no money. Lose all 3 (or run out of money) and the game ends with your final score and a comment from Char.
- It keeps getting harder, with no cap. The level goes up with every order, but each level only makes things a little harder. The grill gets hotter every 2 orders (food cooks and burns faster, and the fire changes colour). As the levels climb, customers get less patient (a bar on the ticket drains; if it runs out they leave and you lose a heart), they want neater sauces (and from level 37 any slip costs a heart), and ingredient prices creep up while tips shrink. The fire changes colour as it gets hotter: orange, red, pink, purple, blue, white-hot.
- Orders get more complex every 2 orders: more toppings and sauce shapes, garnish requests, double and triple burgers, and 2 hot dogs on one plate. They pay a bigger star multiplier.
- The timer on the ticket turns green, yellow, orange, then red as time runs on. Faster orders earn a bigger tip and a speed bonus.
- Two stations: the Grill and the Prep table. Swipe, tap the Grill/Prep tabs, or use the arrow buttons. The shelf is along the top.
- Each station has a wand lying on the stage. Grab it by the handle (only the handle) to move it. Picking a tool pops the new wand in at the bottom centre, inside a star bubble. If you let go of a wand with part of it off the screen, it floats back to the bottom centre.
  - Flipper: slide the head under food and hold for a moment (a ring fills up) to scoop it up; let go to drop it wherever you are (grill, a Cooked spot on the shelf, or the bin). To flip, pick the food up first, then flick up and let go: it lands back where it was, flipped. Only the Flipper flips, and only food it's holding. Bring the Flipper down onto a patty or chicken from above instead and it presses the food: it cooks about 1.5× faster and sweats beads of juice while you hold it there; letting go stops the press. Coming in from below or the side still slides under and picks up.
  - Tongs: rest the tips on food and hold to grab it. Grab near one end and you drag it by that end, so it swings around its other end. Grab near the middle and you lift the whole thing. Let go to drop it. The Tongs never flip. On the Prep table the Tongs pick up anything on the cutting board (sliced chicken, a sandwich, a bun).
  - Knife: saw it up and down across chicken on the board; every stroke is a cut (4 cuts). On the grill, move it onto food and tap the handle to peek inside.
  - Bin (top-left corner of each station, under the menus): drop burnt or unwanted food on it to throw it away.
  - Grill brush: crispy, caked-on gunk builds up along the grill bars where food has been cooking. Food sticks (won't flip) if you put it down where it's already dirty (its own fresh gunk doesn't count), so scrub the gunk away with the Grill brush. Sauce brush: drag it over food to baste near the end of cooking for bonus stars.
  - Sauces: the bottle points down and draws right under your finger. Trace the dotted shape on the food; extra sauce dots on the plate rim count as decoration.
- Hot dogs have 4 sides and never flip. The side touching the grill cooks; swing an end with the Tongs to turn it a quarter. It's judged on its overall doneness (all 4 sides together), so you can catch up a side you missed by turning it back down. It looks raw until it's cooked all over; a side left down too long chars and can burn.
- On the Prep table, warning signs flash on the grill side of the screen when something on the grill needs you: yellow when food is ready to flip or turn, red and fast when it's getting overdone.
- Food cooks slowly with the lid off (a patty takes about 30 seconds a side). The lid makes it cook about twice as fast and warms the top side too (and melts cheese). Tap the Lid button to put it on; tap Open or the handle on the lid to take it off.
- You see the side facing up. The side on the grill shows in its steam, which also comes out through the lid: faint wisps, then steady puffs, then big fluffy clouds when it's ready to flip, then grey smoke when it's getting overdone and dark smoke when it's burnt. Food stays well done for a while before it starts to burn.
- Music: five songs in order of tempo. Spatula Serenade (≈82 BPM) plays on the menu and levels 1–5, then Spatula Speed Run (≈120 BPM) from level 6, Triple Patty Overload (≈150) from level 12, Double Cheeseburger Spell (≈150) from level 18 and The Great Soufflé Collapse (≈150, the most intense) from level 24. Each song slowly speeds up (up to 8%) before crossfading into the next; the last one keeps creeping up to +15%. The music button turns it on or off.
- Leaderboard (button on the title, game-over and pause screens): the first time you finish a run with a score, the game asks for your name (change it any time from the leaderboard). In the online version it's a live, shared top 10 with each player's best run, posted automatically when a run ends (players need Contributor access to the page to post; Viewers can only look). In the APK and browser zip it shows your best runs on that device.
- Menu button (top-left, or Esc on a keyboard) pauses the game: Resume, Music on/off, Leaderboard, Save & quit, and End run, which ends the run and keeps your score.
- Saving: Save & quit saves exactly where you are (food on the grill, the plate, the order and its timer) and goes back to the start screen. The game also saves automatically at the start of each level and right after each order is served, so if it closes mid-level you continue from the last save. With a saved run, the start screen shows Continue and New game; New game asks first, and the saved run's score goes to your best score and the leaderboard. The save is cleared when a run ends.
- Keyboard: Space flips the food the Flipper is holding; on a hot dog, holding the wand on it and pressing Space grabs it right away (no waiting for the ring). With the Knife, Space peeks inside. A / D or the left / right arrow keys switch between the Grill and the Prep board.
- Prep table: the Clear button (bottom-left corner) empties the plate. Tomato and onion each have one shelf button: they land as slices on burgers and hot dogs, and as chopped pieces on a salad. Lettuce also has one button: on a salad order with an empty plate it's the salad greens; otherwise it's lettuce leaves for burgers and hot dogs.
- Rotate food with a two-finger twist, or the mouse scroll wheel.
- For a chicken salad, chicken goes from the shelf onto the cutting board to be sliced; for a chicken burger, the whole chicken breast goes straight onto the bottom bun (it must be cooked through). Patties and hot dogs go straight from the shelf onto the plate. The shelf holds 3 cooked foods.
- Toasting buns: on the Prep table, drag a bun (bottom, top or hot dog) onto a Cooked spot, then on the Grill drag it onto the grill. It toasts golden, then dark brown, then black if left too long. Bring it back to a Cooked spot and onto the plate like a normal bun: a nicely toasted bun adds style points.
- Grilled cheese (from level 9): build it on the grill or on the cutting board: a bottom bun, cheese (and bacon if the order asks), then another bottom bun. On the grill, drop the bun on the grill (carry it over from the Prep shelf) and stack the rest on it; from the board, use the Tongs to put it on a Cooked spot, then onto the grill. Grill and flip it until both sides are toasted and the cheese melts, then put it on the plate and add the sauce (ketchup; mayo too on harder orders).
- Food stacks (v0.1.31): build any dish except a salad on the cutting board (drop a bun on a free spot of the board) or a grilled cheese on the grill, then carry it onto the plate. You can only serve from the plate. The Flipper scoops up a whole stack (sauce and all); the Tongs pick up one piece and whatever sits on it. An empty plate can be lifted and moved. On a salad the toppings come off one at a time; grabbing the greens (or scooping with the Flipper) lifts the plate with the salad. Greens never go on the grill. A stack that's one meat, one bun or a cheese sandwich can go on the grill or a Cooked spot.
- Closed sandwiches are locked (v0.1.32): once a stack has its top bun (or the second bottom bun on an egg sandwich), toppings dropped on it are only garnish and don't count as the order's toppings, so put them inside first. Sauce on top is fine. A closed sandwich moves as one piece, with either tool.
- Melted cheese earns style points (+2 a slice); cheese keeps its melt when an open sandwich comes off the grill.
- Cheese on a toasting bottom bun (on the grill or a Cooked spot) starts a grilled cheese, on any order.
- The cutting board is turned so its handle is off screen, and its surface fills the Prep table.
- Nothing you've paid for is ever lost: a topping that misses the plate isn't used or charged, so just try again. Only the bin throws food away.
- Buns can go straight on the grill to toast: carry one over from the Prep shelf (A / D or the tabs while holding it).
- Eggs: drag the Pan from the Grill shelf onto the grill. It comes out at a random angle; turn it with the scroll wheel or a two-finger twist before you set it down. Drop an Egg into the pan: it cracks in and fills the pan like a ring mould, cooking from raw to over easy to fried (then burnt). Over easy = don't flip it, take it off while the yolk is still soft; fried = flip it once and cook it through. Move the pan by its handle, or drag it into the bin. Burgers can ask for an egg on top.
- Egg sandwich (from level 9): toast two bottom buns, then on the plate put one toasted bottom bun, the egg, any toppings and sauces, and the second toasted bottom bun on top. Untoasted buns are a slip.
- Set a plate on the board first, then build the dish. Patties stack on the bun. For 2 hot dogs, put both buns down, then a hot dog in each. Toppings dropped on the food stay where they land and are scored on accuracy. Dropped on the plate but off the food (or before there's any food on the plate), they become garnishes that cost money but earn style points; buns and greens go on top of them. Dropped off the plate, they are lost for that meal.
