# Data and software used by the Archimedes reader

The reader is an edition of Biblia, built from the GoLearn source (base commit `0df8752166ce91fb43ab59b231f0d6d09576cda4` with the works-edition changes), and shares its interface, styles, word card and analysers.

## Koine Greek form index

The Koine Greek form index is based on MorphGNT: SBLGNT Edition, version 6.12, edited by James K. Tauber ([source](https://github.com/morphgnt/sblgnt); [DOI](https://doi.org/10.5281/zenodo.376200)). The source components have separate terms: the SBL Greek New Testament text is CC BY 4.0 (Society of Biblical Literature and Logos Bible Software; [SBLGNT](https://github.com/Faithlife/SBLGNT)), while MorphGNT morphological parsing and lemmatization are CC BY-SA 3.0 ([licence](https://creativecommons.org/licenses/by-sa/3.0/)). Headword glosses in the index are from Biblia's Greek lexicon inputs, attributed there to Dodson, Abbott-Smith, and Strong's public-domain lexicons. Septuagint counts are used only as counts, not as glosses.

The source token readings are grouped by normalized form and lemma/POS into a compact index; polytonic marks are preserved and grave accents are folded to acute. This is a combined dataset; the text, morphology, and gloss source terms above remain separate.

## Wiktionary-derived dictionary data

Ancient and Modern Greek forms, inflection tables and glosses, and some Latin names, derive from Wiktionary (Wiktionary contributors, partly by way of kaikki.org), under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). They have been regrouped and reformatted by GoLearn.

## Latin word lists

William Whitaker's Words (free for any use; the kigawas/whitakers-words redistribution is MIT). For headwords it lacks, Lewis & Short, A Latin Dictionary (1879), in the Perseus Digital Library TEI edition, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), with glosses shortened.

The program also carries GoLearn's small built-in data for other languages Biblia reads; none of it is shown here.

## Type

EB Garamond, SIL Open Font License 1.1: see `../fonts/EB-Garamond-OFL.txt`. Frank Ruhl Libre, part of Biblia's shared stylesheet, under the same licence: see `../fonts/frank-ruhl-libre-OFL.txt`.
