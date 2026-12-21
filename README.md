<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/nglui-mark-dark.svg">
    <img src="assets/nglui-mark.svg" width="68" height="68" alt="Nglui threshold mark">
  </picture>
</p>

<h1 align="center">Nglui</h1>

<p align="center"><strong>An executable grammar for the language of R’lyeh.</strong></p>

<p align="center">
  <a href="https://rlyehian-cthuvian-translator.netlify.app/">Try the translator</a> ·
  <a href="docs/LANGUAGE_SPEC.md">Read the grammar</a> ·
  <a href="docs/ARCHITECTURE.md">Architecture</a><br>
  <a href="pyproject.toml"><img src="https://img.shields.io/badge/Python-3.10%2B-31585B?style=flat-square" alt="Python 3.10 or later"></a>
  <a href="docs/LANGUAGE_SPEC.md"><img src="https://img.shields.io/badge/Language-R%E2%80%99lyehian-31585B?style=flat-square" alt="R’lyehian"></a>
</p>

Lovecraft gives us an incantation. What would the next sentence be?

Nglui turns English into two registers of R’lyehian: one marks grammatical roles explicitly; the other compresses them into a literary form. Read the results side by side, then turn them back into a gloss to see what each word can mean.

## One sentence, two registers

| | Sentence |
| :-- | :-- |
| English | I do not know everything. |
| Explicit | `Ya-yr na kadishtu nilgh'ri-ef` |
| Literary | `Ya na kadishtu nilgh'ri` |

The role endings disappear; the negation stays. In the explicit register, `-yr` marks the subject and `-ef` marks the object. The literary register can leave those roles to context. The two forms follow from a grammatical decision, not two different style prompts.

## Read the incantation back

> ph'nglui mglw'nafh Cthulhu R'lyeh wgah'nagl fhtagn

In [Lovecraft’s text](https://www.hplovecraft.com/writings/texts/fiction/cc.aspx) the sentence receives a literary translation. In [Nglui’s lexicon](docs/LANGUAGE_SPEC.md#core-roots), `fhtagn` carries a range: *wait, dream, lie dormant*. A gloss exposes those readings rather than choosing a single English sentence for you.

The name comes from **nglui**, *gate* or *threshold* in the project's vocabulary. It is the root that appears inside `ph'nglui`, the opening word of the incantation.

## A language you can inspect

Nglui starts from phrases in the fiction and makes the additional choices a working language needs: how to mark roles, form new compounds, and vary a sentence by register. The [specification](docs/LANGUAGE_SPEC.md) describes those choices with examples; [lexemes](data/lexemes.yaml) and [affixes](data/affixes.yaml) make them concrete. The project treats literary source phrases, community readings, and its own extensions as distinct kinds of evidence.

The translation pipeline separates **interpreting the source**, **realizing the grammar**, and **explaining the result**. Lexical entries supply reusable terms. The grammar places role, tense, and polarity markers. In the other direction, the glossing engine shows candidate readings instead of pretending the literary form determines a unique reconstruction.

### Where the model fits

In the web translator, the AI route plans whole sentences. It can resolve a paraphrase even when the original English verb is absent from the rule engine’s verb table. The runtime checks the plan against the source and realizes both registers with the project’s morphology; the model does not invent the output format. Existing dictionary forms take precedence, and ordinary translation does not write visitor text into the shared lexicon. Use the rule-only option to translate without sending text to a model.

[Sentence planning](netlify/functions/sentence-plan.mjs) · [Runtime](netlify/functions/rc1-runtime.mjs) · [Web tests](tests-js/sentence-plan.test.mjs)

### A writer’s workflow

1. Translate a line of dialogue and compare the two registers.
2. Gloss the rendering to see which roles or readings are explicit.
3. Keep the formal version in your notes; use the condensed version in the scene.

## Run locally

The Python CLI provides forward translation and reverse glossing. From a checkout:

```sh
python -m pip install -e .
python -m cthuvian_translator.cli translate "I do not know everything."
python -m cthuvian_translator.cli translate "I do not know everything." --register high
python -m cthuvian_translator.cli gloss "ph'nglui mglw'nafh Cthulhu R'lyeh wgah'nagl fhtagn"
```

<details>
<summary>Web workspace and development checks</summary>

```sh
npm ci
npm test
npm run build
npm run dev
```

Run the Python tests after installing the development extras with `python -m pip install -e ".[dev]"`, then `python -m pytest`. See the [architecture notes](docs/ARCHITECTURE.md) for the CLI and browser implementations, and [model configuration](docs/LLM_PLUGIN.md) for provider setup.

</details>

[Grammar](docs/LANGUAGE_SPEC.md) · [Offline lexicon](docs/OFFLINE_LEXICON.md) · [Architecture](docs/ARCHITECTURE.md) · [Development issues](https://github.com/ChouYuanjue/Rlyehian-Cthuvian-Translator/issues)
