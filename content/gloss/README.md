# Hard words of the texts

Words that are above the level of their text, or rare, are underlined in the reader; a tap opens a small card: translation (or a simple English explanation) and an example.

A word is marked when the app's dictionary gives it a higher level than the text, when it is a rare word of the same level (wordfreq), or when the dictionary does not have it and it is listed in words-*.txt. Names, numbers and nationalities are not marked.

- `words-*.txt`: words missing in the dictionary: `word,other form|part of speech|перевод|simple explanation|example`
- `senses-*.txt`: words of the dictionary used in another sense: `word|pos @regex > title|pos|перевод|explanation|example`. The regex is matched against the sentence with the word in [brackets]; without it the line covers all uses; `> -` means "don't mark". `skip:` lists words never marked, `names:` capitalized words that are still marked.

`python3 build_gloss.py` writes `gloss` into public/data/stories/*.json and the Russian into public/data/ru/gloss.json (another language = another such file: "word|explanation" -> translation). Run it again after the texts are rebuilt. Needs `pip install spacy wordfreq` and the model en_core_web_sm.
