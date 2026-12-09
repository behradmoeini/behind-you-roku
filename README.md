# Behind You! Party Word Game (Roku)

A party game for the living room. One player sits with their back to the TV; a word appears and everyone
else makes them guess it before the time runs out.

- **Five ways to give clues:** Talk, Mime, 20 Questions, One-word clues, and Wild mix (every card says how:
  talk, mime, sound effects, draw in the air, slow motion…).
- **Timers:** a race (60, 90 or 120 seconds: as many as you can), one card against the clock (30, 45 or 60
  seconds), or no timer.
- **Team battle** for 2 to 4 teams, 1 to 10 rounds each, with a scoreboard and a winner.
- **13 languages:** English, فارسی, Español, Français, Deutsch, Português, Türkçe, العربية, हिन्दी, 中文, 日本語,
  한국어, Русский. Over 200 words in 12 decks in every language, plus a culture deck written for each one.
- Words you have played are remembered, so a deck does not repeat until you have seen it all.

Remote: **OK** = got it, **►** = skip, **◄** = undo, **▲** = count a question (20 Questions), **Back** = pause.

## Building

    tools/make-all.sh      # art, word decks, sounds (needs Node, Chrome and the UBB checkout's node_modules)
    tools/roku.sh install  # ROKU_DEV_PASSWORD set; ROKU_IP if the Roku is not 192.168.2.22
    tools/roku.sh package  # signed package in dist/

Words live in `tools/words-*.js` (one row per word: en, fa, es, fr, de, pt, tr, ar, hi, zh, ja, ko, ru);
menu text in `tools/ui.js`. Roku cannot draw Hindi, Chinese, Japanese, Korean or Russian, so those words
are shipped as small pictures made on a Mac with its system fonts.

[Privacy](PRIVACY.md) · [Terms](TERMS.md)

## Android TV

The same game as an HTML5 page (`web/`, a port of the Roku scene) inside a full-screen WebView
(`android/`, package `app.behindyou`, TV only, no permissions, no network). On Android every word is real
text, so the word pictures in `images/w/` are not used there.

- `tools/android.sh` → `dist/BehindYou-<version>.aab` (Google Play) and `.apk`; needs JDK 17 and the Android SDK.
  It runs `tools/build-web.sh` (which runs `tools/build-web-words.js` to write `web/data/` from the word lists)
  and copies `web/` with the images, sounds and fonts it uses into `android/app/src/main/assets/www/`.
- `node tools/test-web.js` plays the web game end to end in headless Chrome (about 4 minutes).
- The remote's Back button calls `window.tvBack()` (true = handled, false = close the app).
- Signed with the Play upload key `~/.play-upload-keys/behind-you-upload.jks` (not in the repository).
- Store texts and pictures: `store/play/` (`tools/make-play-art.js` renders the icon, banner and feature graphic).
- Raise `versionCode` in `android/app/build.gradle` for every Play upload.
