# smart-cubby.com

The code behind [smart-cubby.com](https://smart-cubby.com): free games and study tools for students. **No ads, no sign-ups, no tracking.**

- **Map Spotter**: click places on the map, with three tries each. Every continent, all 50 US states, and Manhattan neighborhoods and landmarks.
- **Flashcards**: make a set (or paste a list or a Quizlet export), quiz yourself, and share it with classmates using a short code.
- **Name Hat**: draw names for a secret gift swap. Everyone gets a private link that shows only whose name they got.
- **Toolbox**: a coin flipper, a metronome, a calculator (basic and scientific), a chromatic tuner, and an English dictionary with synonyms.
- **Math Tools**: a unit circle you can drag around, with the angle, x = cos θ and y = sin θ, exact values like √3/2 at special angles, and sine and cosine waves that trace as you go. Plus **Matrices**: drag where î and ĵ land (or type a 2×2 matrix, or pick an example like a rotation or a mirror) and watch the grid and a letter F bend. It shows the determinant as the change in area and draws the eigenvectors, the directions that don't turn. A closed-by-default section combines two matrices and shows that order matters.
- **Chemistry Tools**: a periodic table you can color by group or by electronegativity, atom size or ionization energy, with atomic masses, electron shells and configurations; phase diagrams for water, carbon dioxide, nitrogen, oxygen, methane and ammonia that tell you the phase at any temperature and pressure; and the nuclear binding energy curve, with fusion and fission examples. A "Simple / More" switch adds detail for high school.
- **Sound Effects**: 18 sounds, from thunder and sonar to a slide whistle and a sad trombone, plus a Doppler-effect demo with a speed slider. Any sound can be saved as a .wav file for projects.

## Want to help?

- **Found a bug or have an idea?** Open an issue in the **Issues** tab.
- **Want to change the code?** Read [CONTRIBUTING.md](CONTRIBUTING.md), then open a pull request.
- **Found a security problem?** Please report it privately. See [SECURITY.md](SECURITY.md).

GitHub accounts are for ages 13 and up. Younger students can ask a parent or teacher to post their idea.

## License

The code is free to reuse under the [MIT License](LICENSE). The Smart Cubby and Pigeon names, the pigeon mascot, and the `/schools` pages are not part of that license. See [TRADEMARKS.md](TRADEMARKS.md).

---

# Notes for the site owner

The rest of this file explains how the site is run.

- **Homepage** (`/`): Smart Cubby for students, with free games and study tools.
- **Unlisted sales pages** (`/schools/`): the original Smart Cubby phone-cabinet pitch for schools, plus the faculty portal demo. Nothing on the site links here, and search engines are told not to list these pages. Anyone with the link can still open them.

## Where everything lives

| What | Where |
| --- | --- |
| Domain name (smart-cubby.com) | **GoDaddy**. It only holds the name; its DNS points to Netlify. |
| Hosting | **Netlify**, site connected to this GitHub repository. |
| Website files | This repository, in the `public/` folder. |
| Saved flashcard sets | **Netlify Blobs**, store named `flashcard-sets`. In Netlify: open the site, then **Blobs**. |
| Usage counts | **Netlify Blobs**, store named `stats-events`. Read them at `smart-cubby.com/stats/` (password below). |

## How updates go live

Any change committed to this repository's `main` branch deploys automatically. It takes a minute or two. To check, look at the **Deploys** tab in Netlify. To undo a bad change, open an older deploy there and click **Publish deploy**.

You can edit or upload files right on github.com: open a folder, then **Add file → Upload files**.

## What's in this repository

```
public/                      the website, served as-is
  index.html                 homepage (mascot, tagline, list of games and tools)
  map-spotter/               Map Spotter geography game
    index.html               the game, plus the menu of maps (names and outlines)
    map-logic.js             the game's rules: map addresses, modes, scoring
    maps/                    one file per map (usa.json, manhattan.json...), loaded when a map is picked
  flashcards/                Flashcards: make, share and study card sets
  name-hat/                  Name Hat: draw names for a gift swap and send private links
  toolbox/                   Toolbox: coin flip, metronome, calculator, tuner, dictionary (one page, five tabs; #coin ... #dictionary)
    calc-logic.js            calculator math: reads and works out an expression, without eval
    tuner-logic.js           tuner math: finds a sound's pitch and its note and cents
    dict-logic.js            dictionary lookups: base forms (geese -> goose), suggestions, misspellings
    dict/                    the dictionary itself: about 67 files built from WordNet (don't edit by hand)
scripts/build-dictionary.mjs rebuilds toolbox/dict from WordNet, including the word filter
  math-tools/                Math Tools page: tabs for the unit circle and matrices
    math-logic.js            angles, radians as fractions of π, exact sine/cosine at special angles
    linalg-logic.js          2×2 matrices: apply, multiply, determinant, eigenvectors, the examples
  chemistry/                 Chemistry Tools page: tabs for the periodic table, phase diagrams and binding energy
    elements.js              the 118 elements (from PubChem), one row each
    chem-logic.js            table layout, electron shells, phase diagram curves, binding energies
    chem-page.js             the page's script: drawing and interaction for all three tools
  sound-effects/             Sound Effects page
    sounds.js                the 18 sounds: each is a recipe of tones, noise and filters
    sfx-logic.js             Doppler physics and saving a sound as a .wav file
    name-hat-logic.js        the rules: cleaning the name list, the draw, packing results into links
  how-its-built/             the story of how the student site is being built with Claude Code (linked from the homepage footer)
  schools/                   hidden sales pages, PDF overview, cabinet photos
    smart-cubby-demo/        faculty portal demo
  _redirects                 old addresses (like /smart-cubby-demo/) now go to /schools/..., and map addresses go to Map Spotter
  stats/                     private usage report (password protected, hidden from search)
  _headers                   keeps /schools/ and /stats/ out of search engines
netlify/
  functions/sets.mjs         small server program that saves and loads flashcard sets
  functions/stats.mjs        records anonymous usage counts and builds the stats report
  lib/sets-core.mjs          the rules for sets: codes, size limits, edit-code checks
  lib/stats-core.mjs         what gets counted and how the report adds it up
tests/                       automatic checks, run with `npm test` (Map Spotter, every map file, Name Hat, Toolbox, dictionary, Sound Effects, Math Tools)
.github/workflows/test.yml   runs `npm test` on every pull request and change to main
netlify.toml                 tells Netlify to publish public/ and where the server program is
package.json                 the one add-on the server program needs (@netlify/blobs), and `npm test`
LICENSE, TRADEMARKS.md       what others may reuse (the code) and what stays yours (names, mascot, /schools)
CONTRIBUTING.md, SECURITY.md how people suggest changes or report problems
```

## Adding a new game or tool

1. Add a folder under `public/` (for example `public/word-search/index.html`). It becomes `smart-cubby.com/word-search/`.
2. Add a card for it on the homepage: copy one of the `<a class="game">` blocks in `public/index.html` and change the link, title, tags and description.
3. Link back to the homepage with `<a href="/">← Smart Cubby</a>` at the top of the new page.

## Adding a map to Map Spotter

1. Add the map's file to `public/map-spotter/maps/`, for example `maps/brooklyn.json`. It holds the map's size, the places students click (`game`: an id, a name and an outline for each, or `"dot": true` with a `cx`/`cy` point for a place shown as a dot) and the grey background shapes (`context`). A map can also use another map as its background with `"base"`: Manhattan Landmarks has only its landmarks and `"base": "manhattan"`, so the neighborhoods are drawn as plain land under the dots without being copied.
2. In `public/map-spotter/index.html`, add a line for it to the menu list (the `mapmenu` block: name, how many places, size and a small outline), and add its name to `ORDER`.
3. To see it in the stats report, add it to `REGIONS` in `public/stats/index.html`.
4. Run `npm test`. It checks that the file matches the menu (name, count, size), that ids and names aren't repeated, and that the map has a card and a stats line.

Each map has its own address, like `smart-cubby.com/map-spotter/europe` (`public/_redirects` sends these to the game page). A map can have a second mode instead of its own card: give its menu line `"parent"` (the main map) and `"mode"` (the button name), like Manhattan Landmarks at `/map-spotter/manhattan/landmarks`.

## How Flashcards works

- A student makes a set. The site saves it and shows two codes:
  - a **share code** like `K7P-4RW` for classmates, who can type it in or use the link `smart-cubby.com/flashcards/#K7P-4RW`;
  - a private **edit code** like `MP9V-XR9B`, needed to change or delete the set.
- Codes use only consonants and the digits 2-9, so they can't spell words and you can't mix up 0/O or 1/I/L.
- Only the set name and the cards are saved. No names, emails or other personal details. The edit code is stored scrambled (hashed), so even we can't read it back.
- Limits: up to 200 cards per set, 300 characters per side, 80 characters per set name.
- **Paste a list:** in the editor, students can paste a word list, a Quizlet export, or a table copied from Google Docs, Word or a PDF, or open a .txt/.csv file. `public/flashcards/parse-list.js` splits each line at a tab, dash, equals sign, colon or comma. This happens entirely in the student's browser; nothing extra is sent anywhere.
- Sets never expire on their own.
- **To remove an inappropriate set:** in Netlify, open the site, then **Blobs** → `flashcard-sets`, find the entry named after the share code, and delete it.

## How Name Hat works

- The organizer types the names (and optionally what it's for and a note like a spending limit), then draws. Nobody draws themselves; everyone gives one gift and gets one.
- Each person gets a private link like `smart-cubby.com/name-hat/#…`. Their result (their name, whose name they got, the title and note) is scrambled into the part after `#`. **Browsers never send that part to the website**, so names and matches are never seen or saved by the site. Name Hat has no server code at all.
- The scrambling only stops a name being read off the link at a glance. Whoever has the link can open it, so the organizer could peek, just like with a real hat. The page says so.
- The organizer's hat (names and links) is kept in their own browser for up to 60 days so they can finish sending links, with a button to clear it.
- Drawing again makes new links. Old links still open but show the old draw, so the page warns to only redraw before anyone has looked.

## How the Toolbox works

- Everything runs in the student's browser. There's no server code.
- **Tuner:** the microphone is on only while the tuner is running, and turns off when the student presses Stop, switches tools or leaves the page. The sound is analyzed on the device and never recorded, sent or saved.
- **Metronome:** clicks are booked on the browser's audio clock a moment ahead, so the beat stays steady even if the page is busy.
- **Calculator:** answers are rounded to 12 significant digits, so 0.1 + 0.2 shows 0.3. Errors (like dividing by zero) are shown in words, never as a wrong number.
- **Coin flip:** uses the browser's secure random numbers, so every flip is a fair 50/50.
- **Dictionary:** about 145,000 words from WordNet 3.1 (Princeton University), stored on this site in `public/toolbox/dict/`, so lookups never go to another company. A lookup downloads one small file (about 100 KB). "Say it" only uses voices built into the device, so the word isn't sent anywhere either. "+ Flashcard" collects words in the student's own browser; "Make flashcards" opens a new Flashcards set with them.
- **Dictionary filter (middle school):** rude and adult words and meanings are removed when the dictionary is built: WordNet's own labels (obscenity, ethnic slur, disparagement, slang), definitions about sex or private body parts, and the open-source LDNOOBW list of offensive words. A few words on that list have innocent meanings, which are kept (ass = donkey, cock = rooster, tit = bird). Sexual orientation and gender identity words are kept for everyone, with neutral definitions. The build refuses to finish if a listed word gets through. To change the filter, edit the top of `scripts/build-dictionary.mjs` and follow the steps written there.
- **Credits:** WordNet 3.1 © 2011 Princeton University (license in `public/toolbox/dict/WORDNET-LICENSE.txt`). Word filter list: LDNOOBW, CC BY 4.0.

## How Math Tools works

- Each tool is a tab and a section on `public/math-tools/index.html`, drawn with SVG by the page's script. Links can open a tab directly: `/math-tools/#matrices`. The unit circle and the waves share one vertical scale, so on wide screens a dashed line carries the point's height straight across to the sine wave.
- Exact values are worked out from the reference angle and the quadrant's signs, and tests check every one against the real sine and cosine.
- **Matrices:** a matrix is stored as `[a, b, c, d]`; its columns are where î and ĵ land. Play slides from the identity to the matrix. When combining, B·A means "do A first, then B". Eigenvectors and the determinant are always for the final matrix, and tests check them for rotations, shears, mirrors and scalings.
- **Adding a tool:** add a tab and a section to the page, add its id to `MATH_TOOLS` in `netlify/lib/stats-core.mjs`, and add its name to `mtNames` in `public/stats/index.html`.

## How Chemistry Tools works

- **Element data** comes from PubChem (U.S. National Institutes of Health) through the MIT-licensed `periodic-table-data` package, saved once into `elements.js`. A few masses PubChem rounds short (lithium as 7) are replaced with the IUPAC standard atomic weights textbooks print. Atom size is the van der Waals radius. The heaviest elements have predicted values or none.
- **Phase diagrams:** each substance has its measured triple point, critical point and one more point on the liquid–gas line (usually the normal boiling point). The liquid–gas line is fit exactly through those three; the solid–gas line uses the Clausius–Clapeyron equation; the melting line is a straight line from an approximate slope (it tilts backwards for water). Tests check that each substance melts, boils or sublimes at its real temperature at 1 atm.
- **Binding energy:** binding energy per nucleon for about 50 nuclei, from measured atomic masses (Atomic Mass Evaluation 2020). Tests check the peak is at nickel-62/iron-56 and that deuterium–tritium fusion releases 17.6 MeV.
- **Simple / More:** the switch is remembered in the browser (`localStorage`). "More" adds units like kelvin and kilopascals, electron configurations and the equations behind the curves.
- **Adding a substance:** add it to `SUBSTANCES` in `chem-logic.js` with its triple, critical and boiling points. **Adding a tool:** add a tab and a section, add its id to `CHEM_TOOLS` in `netlify/lib/stats-core.mjs`, and add its name to `chNames` in `public/stats/index.html`.

## How Sound Effects works

- There are no recordings. Every sound is made by the browser from tones, noise and filters (Web Audio), so there's nothing to download and no one else's sounds to license. Sounds students save are theirs to use.
- The same recipe plays a sound and saves it: **Save .wav** renders the sound off-screen, levels it and saves a standard 16-bit .wav file that video and slideshow apps accept.
- **Doppler effect:** a siren or car drives past at the speed you pick. The pitch, loudness and left-right position follow the real physics (speed of sound 343 m/s), and the page shows how much higher and lower it sounds at that speed.
- **Adding a sound:** add a recipe to `sounds.js` (the existing ones show the building blocks), put its id in a group at the top of the page script in `sound-effects/index.html`, and add the id to `SOUNDS` in `netlify/lib/stats-core.mjs`. A test checks the two lists match.

## Usage stats

`smart-cubby.com/stats/` shows visits per day and per page, flashcard sets made, opened and studied (with % right), Map Spotter games per map with average scores, Name Hat draws and links opened, which Toolbox tools get used, and which sound effects are played and saved, and Math Tools use. Pick 7 days, 30 days, 90 days or a year.

- **Password:** set in Netlify under **Project configuration → Environment variables**, as `STATS_PASSWORD`. To change it, edit the value there and redeploy (Deploys → Trigger deploy).
- **What's counted:** only *what* was used: page opened, set made/opened/studied, map game started/finished and its score, Name Hat drawn (with how many people) and a link opened, and a Toolbox tool used (counted once per visit). No names, emails, IP addresses, cookies or device IDs. So the report shows how much the site is used, not how many different people use it.
- **Your own visits:** at the bottom of the stats page, tick "Don't count my own visits on this browser."
- **New games:** to count a new page, add the same small `scHit` script that's at the bottom of `public/index.html`, and add the page name to `PAGES` in `netlify/lib/stats-core.mjs` and in `public/stats/index.html`.
- Each count is one tiny entry in the `stats-events` store. To start the counts over, delete that store's entries in Netlify's Blobs page.

## Costs and limits

Netlify's free plan gives a monthly allowance of "credits" shared by the whole site. The flashcard and stats servers use very little, but every page visit now also makes one small server call to be counted. If the allowance ever runs out on the free plan, **the whole site goes offline until the next month**. Check usage under **Billing** in Netlify. A paid plan can top up automatically instead.

## Reviewing suggestions (open source)

This repository is public. Anyone can read it, and people with GitHub accounts can open issues and pull requests.

- **Nothing goes live until you merge it.** A pull request is only a proposal.
- **Deploy previews:** Netlify's *untrusted deploys policy* is set to **Require approval** (Project configuration → Developer settings → Continuous deployment). An outside pull request shows up at the top of the **Deploys** tab waiting for approval. **Don't approve one you haven't reviewed.** A preview runs the suggested code with access to the real flashcard storage.
- **Before merging,** look for anything that adds ads, sign-ups, outside scripts or trackers, sends data somewhere new, or touches `netlify/` (the server code). When in doubt, ask Claude or another developer to review it.
- **Security reports** arrive privately under the repository's **Security** tab.
