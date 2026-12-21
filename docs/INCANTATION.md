# Reading the incantation

> Ph’nglui mglw’nafh Cthulhu R’lyeh wgah’nagl fhtagn.

The line appears in H. P. Lovecraft’s [*The Call of Cthulhu*](https://www.hplovecraft.com/writings/texts/fiction/cc.aspx), together with a literary rendering about Cthulhu dreaming in R’lyeh. The fiction does not supply a word-by-word grammar. The distinctions below are useful precisely because a literary translation, a community reconstruction, and an executable grammar answer different questions.

## What is in the text?

The incantation, its named figures and places, and its literary rendering belong to the story. It provides the starting phrase, not a dictionary of R’lyehian. When reading it aloud or citing it, start with the source text.

## What can a gloss show?

- **`ph’nglui`** is read in Nglui as *beyond the threshold*. The root `nglui`, *gate / threshold*, is also available in new utterances.
- **`wgah’nagl`** is glossed as *dwelling-place*, while **`fhtagn`** keeps several neighboring readings visible: *wait, dream, lie dormant*.
- Proper names can remain names. A gloss is allowed to leave a name uninterpreted rather than adding an invented etymology.

These are readings adopted by the [language design](LANGUAGE_SPEC.md), informed by the [reconstruction notes](https://www.runnelzhang.com/library/linguistics/miscellanea-xii-cthuvian-reconstruction). They are not annotations attributed to Lovecraft.

## What happens when we write a new line?

Nglui makes explicit choices about grammatical roles, negation, and compounding so the system can form sentences not found in the story. For a small controlled example, compare `Ya-yr na kadishtu nilgh'ri-ef` with `Ya na kadishtu nilgh'ri`: the grammatical roles become implicit, but the negative marker remains. That is a decision in the implemented grammar, not evidence about the fictional language’s history.

[Gloss the phrase](https://rlyehian-cthuvian-translator.netlify.app/) · [Language rules](LANGUAGE_SPEC.md) · [Back to Nglui](../README.md)
