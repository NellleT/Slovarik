# Slovarik (Wortschätzli)

Anki-style flashcards for German vocabulary. Type a word and Slovarik fills in the rest: a German definition, the article, the forms, an example sentence, and English and Russian translations. Reviews are scheduled with FSRS, the same algorithm modern Anki uses.

![Review card](docs/review-light.png)

## Install

**macOS** — with Homebrew:

```bash
brew tap NellleT/slovarik https://github.com/NellleT/Slovarik
brew install --cask slovarik
```

**Windows** — download `Slovarik_*_x64-setup.exe` from the [latest release](https://github.com/NellleT/Slovarik/releases/latest), or use [Scoop](https://scoop.sh) (Homebrew doesn't run on Windows):

```bash
scoop bucket add slovarik https://github.com/NellleT/Slovarik
scoop install slovarik
```

Update with `brew upgrade --cask slovarik` or `scoop update slovarik`.

> The app isn't signed with a paid Apple Developer certificate, so the Homebrew cask clears the quarantine flag after installing. Otherwise macOS would refuse to open it.

## How it works

- **Adding words.** Type a word — with its article if you like (“die Bank”), or with “sich”. Everything comes from the German [Wiktionary](https://de.wiktionary.org). If Wiktionary has no translation, MyMemory fills it in. You can edit any field before saving. Inflected forms lead back to the dictionary form: “Häuser” → *das Haus*, “lief” → *laufen*. You can also paste a whole list of words at once.
- **Topics.** Set a topic above the word field (“Computing”, “Food & cooking”, or a name of your own) and every word you add goes under it. For the built-in topics Slovarik picks the meaning that belongs to the topic, with that meaning's translations and example: *die Maus* under Computing is the computer mouse, *der Speicher* is memory, not the attic. To fix words added earlier, paste them again in list mode with a topic and tick “Update words already in the dictionary”: the meaning changes, progress and notes stay. The dictionary can be filtered by topic, and review cards show it.
- **Learning one topic.** On the Learn screen a menu next to the counters picks “All topics” or one topic (or words without a topic), each with what is left for today; the choice is remembered. In Settings the daily limit of new words is shared by all topics, or set per topic with “Separately for each word topic” — say, 2 new computing words and 10 without a topic a day.
- **Working with many words at once.** In the dictionary, “Select” turns on ticks: click words, Shift+click for a range, or “Select all” for everything the filters show (a whole topic, say). Then give them a topic, reset their progress or delete them, with undo. A new topic leaves the review schedule as it is.
- **Reviewing.** A card shows the word; press Space to see the answer. Then rate how well you remembered it: Again, Hard, Good or Easy (keys 1–4). FSRS uses that rating to decide when you'll see the word next: in minutes, days or months.
- **Gender by color:** *der* is blue, *die* is red, *das* is green. You can hide the article on the front of the card and recall it yourself.
- **Stats:** a chart of how many words are new, being learned and learned for good on every day, with a breakdown by topic; plus a streak, a heatmap of study days and a forecast of upcoming reviews.
- **Also included:** reverse cards (Russian → German), pronunciation with the system voice, and light and dark themes.
- **Interface language:** English, Deutsch or Русский — switch it in Settings.
- **Your data stays on your computer**, in a single `slovarik.json` file with a daily backup next to it. Export and import as JSON or CSV.
- **Optional sync between computers** through a secret gist on your GitHub. In Settings → Sync, create a token with the “gist” scope and paste it in. The app then syncs on start, after changes and every few minutes. Words, edits, reviews and deletions from every computer are merged. The token is kept in the system keychain, never in the synced file. A secret gist isn't listed on your profile, but anyone with its link can open it.

![Adding a word](docs/add-dark.png)

## Building from source

You need Node.js 20+ and [Rust](https://rustup.rs).

```bash
npm install
npm run tauri dev     # run the app
npm test              # tests
npm run tauri build   # build an installer
```

To release a new version, run `npm version 0.2.0 && git push --follow-tags`. GitHub Actions builds the macOS and Windows apps, publishes the release and updates the Homebrew and Scoop manifests.

The code is MIT-licensed. Wiktionary content is available under CC BY-SA 4.0.
