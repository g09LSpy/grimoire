# Rules data

Run `node scripts/rules.ts` with Node 24, or supply a local Markdown file as its first argument. Only the pinned SHA-256 input is accepted. Run `node --test tests/rules.test.mjs` to validate the prebuilt offline shards. Load `rules/index.json` first and only fetch the file listed for the chosen category. Treat Markdown as untrusted text.

This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

[Markdown conversion by your5e](https://github.com/your5e/5e-srd-markdown/tree/f1f5060fd975aa2ffc3e4b336560ded479934d80/dnd/521), under the same license. Grimoire divides it by category, adds identifiers, metadata and equipment summaries, and restores a missing initiative line from [page 290 of the original PDF](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf#page=290). Consult the original for disputed values. Conditions also appear in the glossary. Class entries include subclass features. Tables omit monster stat matrices, which are kept in the monster entries.
