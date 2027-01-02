# Languages of the app

The interface, explanations and word translations exist in English (the source), Russian (`content/ru`, `accent-lab/src/i18n/ru.ts`) and Spanish (`content/es`, neutral Latin American, "tú"). Texts, examples and exercises always stay in English.

## Adding a language (example: `pt`)

1. Translate everything, name by name (`ui`, `sounds`, `grammar-*`, `phrasal`, `irregular`, `vocab-*`, `gloss`):
   - `python3 content/i18n/work.py pt list` shows what is ready;
   - `python3 content/i18n/work.py pt dump vocab-A1 0 400` prints the English lines (words also with the Russian translation: it shows which meaning is meant);
   - `python3 content/i18n/work.py pt put vocab-A1 < lines.txt` saves the translations, in the same order, with `#N` lines as check marks.
2. Rewrite, do not translate, the explanations that compare English with the learner's language (sounds, grammar A1–A2).
3. Words: one or two synonyms separated by a comma, clarifications in parentheses. The games compare these parts to keep words with the same meaning apart.
4. Plurals: `{0#one|few|many}`; languages with two forms use `{0#day|days}` (`src/i18n/index.ts`). `[where]` at the start of a key only tells equal English words apart and is not translated.
5. Add the language to `LANGS` in `accent-lab/src/i18n/index.ts` and to `T` in `accent-lab/index.html` (start page).
6. `python3 content/i18n/build.py pt` writes `accent-lab/public/data/pt/` and `accent-lab/src/i18n/pt.ts`.
7. In `accent-lab/`: `node ../content/i18n/check_ui.cjs pt`, then build. The service worker saves for offline use only the language in use.
8. Right-to-left languages need work on the screens first. Languages with other letters need a font for them.

Changing a Spanish text: edit `content/es/*.json`, run `build.py es`.
