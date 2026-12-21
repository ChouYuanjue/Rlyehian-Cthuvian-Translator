# Nglui

*An executable grammar for the language of R’lyeh.*

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/threshold-dark.svg">
  <img src="assets/threshold.svg" width="820" alt="Nglui reads ph’nglui as beyond the threshold">
</picture>

> Ph’nglui mglw’nafh Cthulhu R’lyeh wgah’nagl fhtagn.

The incantation is attested in [*The Call of Cthulhu*](https://www.hplovecraft.com/writings/texts/fiction/cc.aspx). The plate shows **a reading adopted by Nglui**, not a gloss supplied by Lovecraft. *Nglui*, “gate” or “threshold,” is the project’s name and its starting point: what can we write on the other side of the surviving phrase?

**[Open the translator](https://rlyehian-cthuvian-translator.netlify.app/)** · [Read the incantation](docs/INCANTATION.md) · [Explore the grammar](docs/LANGUAGE_SPEC.md) · [Browse specimens](#specimens)

## Read a word

In the fiction, the speaker gives the incantation an English rendering. A dictionary does something different: it leaves the possible readings of a word visible.

| Form | Reading used by Nglui |
| :--- | :--- |
| `ph’nglui` | beyond the threshold; dead |
| `wgah’nagl` | a place of dwelling |
| `fhtagn` | wait, dream, lie dormant |

Waiting, dreaming, and lying dormant need not name different states in the fiction. The reverse tool returns a **gloss** rather than quietly deciding which English sentence you meant. [Read the notes on the source and the gloss →](docs/INCANTATION.md)

## Write the next sentence

> I do not know everything.

| Register | Rendering |
| :--- | :--- |
| **Explicit** | `Ya-yr na kadishtu nilgh'ri-ef` |
| **Literary** | `Ya na kadishtu nilgh'ri` |

The endings disappear; the negation stays. In the explicit version, `-yr` marks the subject and `-ef` the object. The literary form can leave both roles to context. Both are generated from the same analysis rather than by asking a model for two styles of vaguely alien text.

In the translator, start with a line from your scene. Compare its two registers, then gloss the one you prefer. The explicit rendering is a useful note for your future self; the literary rendering is the one you may want your characters to say.

## Specimens

These examples come from the rule-only web engine. Each illustrates a different decision in Nglui’s grammar.

### The hidden city

> The scholar wrote a book about the hidden city.

| | Rendering |
| :--- | :--- |
| Explicit | `kadishtu-nyth-yr nafl'athg eeh-ftaghu-ef l'r'luh wgah'nagl-ri` |
| Literary | `kadishtu-nyth nafl'athg eeh-ftaghu l'r'luh wgah'nagl-ri` |

Read `nafl'athg` as a non-present form of *write or inscribe*. A book is `eeh-ftaghu`, a compound built on *knowable content* and *surface*. The word for the city treats it as a collection of dwelling places. The sentence makes an ordinary scene available in the same vocabulary as the ritual fragment.

### Into a gate

> The machine transforms the body into a gate.

| | Rendering |
| :--- | :--- |
| Explicit | `fmagl-yr wk'hmr bthnk-ef nglui-ep` |
| Literary | `fmagl wk'hmr bthnk nglui-ep` |

Notice the ending that **does** stay: `nglui-ep`. Here the gate is what the body becomes, not where the transformation happens. Both renderings keep that relation even though the literary form drops the ordinary subject and object suffixes.

### A word for pencil

> I write with a pencil.

`Ya-yr athg athg-fmagl-vra`

The engine uses `athg-fmagl`, a *writing tool*, for `pencil`. The parts of the compound remain readable; it is not an English word respelled to look unfamiliar.

## A reader’s key

The [grammar](docs/LANGUAGE_SPEC.md) gives the full inventory. These few marks are enough to begin reading the examples above.

| Mark | What it tells you | Where to see it |
| :--- | :--- | :--- |
| `-yr` | Subject, agent, or experiencer | `Ya-yr`, *I* as the experiencer of knowing |
| `-ef` | Object or theme | `eeh-ftaghu-ef`, *a book* as the object of writing |
| `-ep` | Result of a change | `nglui-ep`, *into a gate* |
| `na` | Negation | `na kadishtu`, *not know* |
| `nafl'` | Non-present; context supplies the more specific reading | `nafl'athg`, *wrote* in the example above |

Read the [lexemes](data/lexemes.yaml) alongside the [affixes](data/affixes.yaml) to see what belongs to the root and what the sentence adds. In a gloss, one surface form can point to several senses; in a scene, the surrounding words can do the work of choosing among them.

## Use the grammar as a tool

Nglui combines a small literary source corpus, community readings, and new rules for writing beyond the surviving material. The [specification](docs/LANGUAGE_SPEC.md) explains how roles, polarity, and word formation work. The [lexemes](data/lexemes.yaml) and [affixes](data/affixes.yaml) carry those decisions into the implementation.

The web translator’s AI route interprets the **whole sentence** and proposes a structured plan. The grammar realizes both registers from that plan, retaining existing dictionary forms when they apply. The rule-only translator and glossing engine remain usable without a model. This separation gives writers an inspectable result and gives language designers a place to change the rules without changing the prose prompt.

[Sentence planner](netlify/functions/sentence-plan.mjs) · [Grammar runtime](netlify/functions/rc1-runtime.mjs) · [Reverse glossing design](docs/ARCHITECTURE.md)

## The reading room

| If you want to… | Start here |
| :--- | :--- |
| Read the source passage and its editorial notes | [The incantation](docs/INCANTATION.md) · [Lovecraft’s text](https://www.hplovecraft.com/writings/texts/fiction/cc.aspx) |
| Understand a form or design a new one | [Language specification](docs/LANGUAGE_SPEC.md) · [Reconstruction notes](https://www.runnelzhang.com/library/linguistics/miscellanea-xii-cthuvian-reconstruction) |
| See how everyday vocabulary is extended | [Offline lexicon](docs/OFFLINE_LEXICON.md) · [Lexical data](data/lexemes.yaml) |
| Understand which work the model does | [Architecture](docs/ARCHITECTURE.md) · [Sentence planning](netlify/functions/sentence-plan.mjs) |
| Write a line or read one back | [Translator](https://rlyehian-cthuvian-translator.netlify.app/) |
| Report an example the grammar handles poorly | [GitHub issues](https://github.com/ChouYuanjue/Rlyehian-Cthuvian-Translator/issues) |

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
