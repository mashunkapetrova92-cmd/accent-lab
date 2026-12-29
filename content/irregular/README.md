# Irregular verbs

23 groups × 8 = 184 verbs, levels A1–C2, grouped by pattern. All explanations, examples, translations and stories are original.
Levels follow a published table with CEFR levels (Mango Languages, A1–B2) and the word lists of the app; C1–C2 and a part of the others were placed by hand.
The forms are American (gotten, dove, snuck, fit); notes name the British ones.

    === id | Title ~~ Название
    > introduction ~~ введение
    # key idea ~~ главная мысль        followed by | cell | cell | rows
    verb | second form(s) | third form | other correct forms or - | meaning | перевод | example with the *second form* | example with the *third form* | note ~~ заметка (optional)
    ~ Story title ~~ Название          the next line is the story, each verb once in {braces}

`python3 build_irregular.py` checks everything and writes the data; `--audio` also records what is missing and cuts the clips.
`SAY` and `AS` are spellings that make the voice read read/lead/wound/dove/hew the right way. After recording run `tests/check_irregular_audio.py`.
