# Nglui

*An executable grammar for the language of R’lyeh.*

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/threshold-dark.svg">
  <img src="assets/threshold.svg" width="820" alt="Nglui reads ph’nglui as beyond the threshold">
</picture>

> Ph’nglui mglw’nafh Cthulhu R’lyeh wgah’nagl fhtagn.

Nglui builds a grammar from the incantation in [*The Call of Cthulhu*](https://www.hplovecraft.com/writings/texts/fiction/cc.aspx). Its name means *gate* or *threshold* in the project’s reading.

**[Open the translator](https://nglui.runnelzhang.com/)** · [Read the incantation](docs/INCANTATION.md) · [Explore the grammar](docs/LANGUAGE_SPEC.md) · [Browse specimens](#specimens)

## Read a word

The incantation’s English rendering reads as a sentence. A gloss shows how its words work.

| Form | Reading used by Nglui |
| :--- | :--- |
| `ph’nglui` | beyond the threshold; dead |
| `wgah’nagl` | a place of dwelling |
| `fhtagn` | wait, dream, lie dormant |

The reverse translator offers a **literal gloss** alongside its English reading. For `fhtagn`, the gloss keeps *wait*, *dream*, and *lie dormant* in view. [Read the source notes](docs/INCANTATION.md).

## Write the next sentence

> I do not know everything.

| Register | Rendering |
| :--- | :--- |
| **Explicit** | `Ya-yr na kadishtu nilgh'ri-ef` |
| **Literary** | `Ya na kadishtu nilgh'ri` |

The explicit register marks the subject with `-yr` and the object with `-ef`. The literary register leaves those roles to context. Both keep `na`, the mark of negation. Compare the two readings, then reverse either one to see its English gloss.

## Specimens

Three examples from the rule-only translator, from everyday vocabulary to the syntax of transformation.

### The hidden city

> The scholar wrote a book about the hidden city.

| | Rendering |
| :--- | :--- |
| Explicit | `kadishtu-nyth-yr nafl'athg eeh-ftaghu-ef l'r'luh wgah'nagl-ri` |
| Literary | `kadishtu-nyth nafl'athg eeh-ftaghu l'r'luh wgah'nagl-ri` |

The prefix `nafl'` puts *write* in the past here. A book is `eeh-ftaghu`, literally *knowledge surface*. The city, `wgah'nagl-ri`, is a collection of dwelling places.

### Into a gate

> The machine transforms the body into a gate.

| | Rendering |
| :--- | :--- |
| Explicit | `fmagl-yr wk'hmr bthnk-ef nglui-ep` |
| Literary | `fmagl wk'hmr bthnk nglui-ep` |

Both registers keep `-ep`: the gate is the result of the transformation. The literary form leaves the subject and object endings implicit.

### A word for pencil

> I write with a pencil.

`Ya-yr athg athg-fmagl-vra`

`athg-fmagl` combines *write* and *tool* to form *pencil*; `-vra` supplies *with*.

## A reader’s key

The [grammar](docs/LANGUAGE_SPEC.md) gives the full inventory. These few marks are enough to begin reading the examples above.

| Mark | What it tells you | Where to see it |
| :--- | :--- | :--- |
| `-yr` | Subject, agent, or experiencer | `Ya-yr`, *I* as the experiencer of knowing |
| `-ef` | Object or theme | `eeh-ftaghu-ef`, *a book* as the object of writing |
| `-ep` | Result of a change | `nglui-ep`, *into a gate* |
| `na` | Negation | `na kadishtu`, *not know* |
| `nafl'` | Non-present; context supplies the more specific reading | `nafl'athg`, *wrote* in the example above |

See the [lexemes](data/lexemes.yaml) for root meanings and the [affixes](data/affixes.yaml) for grammatical endings.

## Use the grammar as a tool

Nglui brings together Lovecraft’s incantation, community readings, and a productive grammar. In AI mode, the translator reads the whole passage and writes both registers using the grammar and lexicon. It can build a compound or paraphrase for a new concept. On the way back, the model reads the R’lyehian alongside its literal gloss and writes natural English. Switch to grammar-only mode for rule-based translation and glossing without a model.

[Sentence planner](netlify/functions/sentence-plan.mjs) · [Grammar runtime](netlify/functions/rc1-runtime.mjs) · [Reverse glossing design](docs/ARCHITECTURE.md)

## The reading room

| If you want to… | Start here |
| :--- | :--- |
| Understand a form or design a new one | [Language specification](docs/LANGUAGE_SPEC.md) · [Reconstruction notes](https://www.runnelzhang.com/library/linguistics/miscellanea-xii-cthuvian-reconstruction) |
| See how everyday vocabulary is extended | [Offline lexicon](docs/OFFLINE_LEXICON.md) · [Lexical data](data/lexemes.yaml) |
| Understand which work the model does | [Architecture](docs/ARCHITECTURE.md) · [Sentence planning](netlify/functions/sentence-plan.mjs) |
| Report a translation issue | [GitHub issues](https://github.com/ChouYuanjue/Rlyehian-Cthuvian-Translator/issues) |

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
