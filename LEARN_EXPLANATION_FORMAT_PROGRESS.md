# Learn: structured AI explanations — progress

Branch: `feature/integrate-syllabus` in both `papers` (backend) and `pcmb-paper` (app).
Started 2026-12-09.

## Problem

The Learn card (Syllabus → topic → "Understand it with AI") showed every explanation as one
block of plain text. The prompt asked the model for six numbered headings and *forbade* Markdown
("do not use # or ** symbols"), and the server stripped any formatting that slipped through. So:

- "Important points" came back as a paragraph, not bullet points.
- Headings were ordinary lines of text, with nothing to set them apart.
- Equations ran inline in sentences; chemistry was written as `H2SO4` / `->`, never as proper
  subscripts and reaction arrows.
- The same six headings were forced onto every mode, even "Show an example", where they don't fit.

## Design

### 1. What the model is asked for (prompt contract, `papers/src/lib/ai-learning/explain.ts`)

The model writes a small, fixed Markdown subset. Small models (qwen3.5 4B) write Markdown
reliably; JSON was rejected because LaTeX backslashes inside JSON strings get corrupted
(`\frac` → form-feed + `rac`, `\theta` → tab + `heta`).

Allowed markup, and nothing else:

| Markup | Meaning |
| --- | --- |
| `## Heading` | a section, headings fixed per mode (below) |
| `- item` | a bullet point (one short line) |
| `- **Term**: meaning` | a labelled bullet (key terms, symbols) |
| `1. step` | a numbered step |
| `$...$` | inline maths |
| `$$...$$` on its own line | a displayed equation |
| `$\ce{...}$` | chemistry: formulas, ions, reactions (`->`, `<=>`, `^`, `v`) |

Units in `\text{}`; no Unicode sub/superscripts, tables, images or links.

Sections per mode (the model fills a literal template; optional sections may be left out):

- **Explain simply**: In one line · The idea · Real-life example · Key formula *(optional)* · Key points · Remember
- **Show an example**: Problem · Given · Solution (numbered steps) · Answer · Remember
- **Go deeper**: Core idea · Key terms · Key formula *(optional)* · How it works (numbered steps) · Common mistakes · Exam tip · Remember

Grounding rules, level guidance and the prompt-cache ordering (shared passage first, mode-specific
template last) are unchanged. `PROMPT_VERSION` 10 → 11 so stored/cached plain-text answers are
regenerated in the new format.

### 2. What the server returns

`explain()` parses the model's Markdown into structure (`parseExplanation`), tolerant of
small-model drift (`**Heading**`, `1. Heading`, `Heading:` lines, `*`/`•` bullets, `\[ \]`
equations, multi-line `$$`). Response keeps every old field and adds `sections`:

```ts
sections: { title: string; kind: SectionKind; blocks: Block[] }[]
Block = { type: 'text'; text } | { type: 'bullets'; items: { label?; text }[] }
      | { type: 'steps'; items: string[] } | { type: 'formula'; tex }
SectionKind = 'summary' | 'idea' | 'example' | 'formula' | 'points' | 'terms' | 'steps'
            | 'problem' | 'given' | 'answer' | 'mistakes' | 'tip' | 'remember' | 'other'
```

`text` stays a readable plain version (old app builds keep working). Truncated replies drop an
unfinished last block; unbalanced `$` is repaired so stray dollar signs never show.

### 3. How the app shows it (`pcmb-paper/src/features/ai-learning/explanation-view.tsx`)

- Each section: icon + bold heading; sections separated by space, not one wall of text.
- **In one line**: larger, emphasised.
- Bullets: real bullet rows; labelled bullets show the term in bold above its meaning.
- Steps: numbered circles with each step beside them.
- Equations: their own tinted box, centred, scrolling sideways if long.
- **Answer** (green), **Common mistakes** (amber), **Exam tip** (violet), **Remember** (brand
  callout) are coloured callouts.
- Chemistry: `katex/contrib/mhchem` registered once, so `\ce{}` renders on web and native.
- Old responses without `sections` fall back to the previous `MathText` rendering.
- Used on the Syllabus Learn card and the AI Learning topic screen.

## Steps

- [x] 0. Commit the earlier Ollama private-network fix (papers `2bb9f48`)
- [x] 1. Plan saved (this file)
- [x] 2. Backend: new prompt contract + `parseExplanation` + `sections` in response, PROMPT_VERSION 11
- [x] 3. Backend tests updated/added; typecheck; AI-learning tests green (papers `c336efb`)
- [x] 4. App: `Explanation` type + `explanation-view.tsx` + mhchem registration
- [x] 5. App: use it on Learn card and AI Learning topic screen
- [x] 6. App typecheck + lint + tests
- [x] 7. Live check against the VPS model (all three modes, physics + chemistry)
- [x] 8. Commit both repos on `feature/integrate-syllabus`

## Notes / results

- **Backend** (`papers`): new `src/lib/ai-learning/explanation-format.ts` holds the format rules,
  the three templates, the parser and the plain-text version. Token budgets: simpler 460,
  example 420, detailed 560 (was 400/340/400). Typecheck clean; 103/103 AI-learning tests pass
  (9 new parser tests; prompt tests updated for the new wording).
- **Live run on the VPS model** (`qwen3.5:4b-q4_K_M`, warm): 21 s / 25 s / 26 s for the three
  styles. All headings were recognised; key points came back as bullets; symbols and key terms
  were extracted as labelled bullets; chemistry came as `\ce{N2(g) + 3H2(g) <=> 2NH3(g)}`; the
  worked example's steps had `\frac` equations and correct arithmetic. No reply was truncated.
- **App** (`pcmb-paper`): mhchem is imported beside KaTeX in `math-text.tsx`, `math-html.ts` and
  `mathml-tree.ts` (a shared `@/shared/katex` module was dropped: Node tests load `mathml-tree.ts`
  directly and can't resolve the `@/` alias). Every maths piece of the live output went through
  the native pipeline with no errors; `\ce{...}` draws N₂, NH₃ and ⇌ properly.
- `npx expo export --platform android` succeeds; its source map has exactly one KaTeX
  (`katex.mjs`) and `contrib/mhchem.mjs`, which imports that same file, so `\ce` is registered on
  the instance the app renders with.
- App typecheck and lint clean; 664/664 app tests pass (6 new in `tests/explanation-view.test.mjs`;
  two render harnesses now mock `explanation-view`).
- Known limits: the model occasionally writes a Unicode `²` in units despite the rule (shown as
  text, harmless); a step's equation may come inline as `... : $$...$$`, which MathText shows on
  its own line.

## Round 2 (2026-12-09): phone feedback

Feedback from screenshots on a phone: no formatting, raw `\ce{...}`, blank space after the
formula, no bold, and the AI notice and "Read it in your textbook" in the way while reading.

- **Cause of "no formatting" and raw `\ce`:** the phone was still running the app JS from before
  round 1 (plain `text` through MathText, no mhchem, so every `\ce` piece fell back to its source).
  The backend had been updated. The user then loaded the new app.
- **Bold key words:** the format asks for the one or two most important words of each sentence,
  point and step in `**bold**`. The parser keeps `**` pairs (drops unpaired ones, unwraps bold
  around maths, strips them from labels and from the plain `text`). `PROMPT_VERSION` 11 → 12.
  `MathText` got an opt-in `emphasis` prop: bold runs on native (`native-math.tsx` word atoms),
  web (`<strong>`) and words-only text. Live run (solubility product, all three styles): bold
  used on 1–2 key terms per line, never whole sentences or maths.
- **AI notice:** now `ExplanationNotice`, one small muted line ("AI explanation · may have
  mistakes") that opens on tap to the full notice and the textbook section it is based on.
- **Textbook pointer:** now a `Disclosure` row ("Read it in your textbook" ▾), closed by default;
  book, chapter, sections and pages show on tap.
- **Blank space after the formula:** seen only in the old build, where the whole explanation was
  one MathText. In the new layout each equation is its own MathText block; to be confirmed on
  the phone.
- Backend 104/104 AI-learning tests; app 667/667; typecheck and lint clean in both.
