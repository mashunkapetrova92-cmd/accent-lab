# Русский язык приложения

- `sounds.json`: объяснения звуков, `grammar-*.json`: правила и пояснения. `grammar-A1.json` и `grammar-A2.json` создаются сами из `content/grammar/A1.txt` и `A2.txt` (там оба языка в одной строке: `English ~~ Русский`). Везде пары «английский текст → русский».
- `build_ru.py` проверяет, что переведено всё, и собирает `accent-lab/public/data/ru/`. Запускать после `content/grammar/build_grammar.py`.
- Меню и настройки: `accent-lab/src/i18n/ru.ts`.
