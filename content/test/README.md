# Level test

Ten variants of 30 questions: five for each level from A1 to C2 (two grammar, one word, one reading, one listening). All texts are original.

`<LEVEL>.txt`: `== n` starts variant n. Lines: `G topic | sentence with ___ | right | wrong | wrong | wrong` (topic = id of a grammar lesson, shown under "Rules to repeat"), `V | sentence | right | …`, `R text` and `L W: … / M: …`, each followed by `? question | right | …`. The first option is the right one; the app shuffles them.

- `python3 check.py`: form, lengths, topics, how often the right option is the longest.
- `python3 build_test.py --audio`: recordings (public/audio/q, places in clips.json) and public/data/test/*.json; without `--audio` only the data. Then tests/check_test_audio.py.
- Scoring: accent-lab/src/lib/leveltest.ts. tests/sim_level_test.py simulates learners: about 70% get exactly their level, 99% are within one level.
- Results on the learners' devices keep the variant and the numbers of the answers: when a question is replaced, old reviews show the new one.
