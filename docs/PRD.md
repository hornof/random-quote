# PRD — random-quote   (status: APPROVED by hornof, 2026-12-01, revision 2)

Source: [PRD input](https://github.com/hornof/random-quote/issues/1), answered 2026-12-01; reviewed and approved in [PR #5](https://github.com/hornof/random-quote/pull/5), 2026-12-01.
Supporting files: [mockups](mockups/README.md)

## 1. What & why
A one-page website that shows one inspiring quote, with its author, picked at random from a short list kept in the repo. An "Another quote" button shows a different one. It exists for the owner's own use and to share by link.

## 2. Goals and how we'll know
| Goal | Measure |
|---|---|
| A quote is there the moment the page opens | Largest Contentful Paint under 1.5 seconds in Lighthouse's default mobile run (simulated slow 4G), with the quote and author showing and no click (requirement 4) |
| Each press shows something new | 1,000 presses of "Another quote" in a test never show the same quote twice in a row |
| Easy to read on a phone | At 375 px wide, the quote, author and button fit without sideways scrolling and the text is at least 18 px |
| Easy to share | The link opens for anyone, with no sign-in, and shows a title and description when pasted into a chat app |

## 3. Who it's for
- **Visitors** (the owner, and anyone the owner sends the link to): open the page to read a quote, and maybe press the button for a few more.
- **The owner:** also keeps the list of quotes, adding, changing or removing them in the repo.

## 4. User journeys
**A visitor reads a quote**
1. Opens https://hornof.github.io/random-quote/ on a phone or computer.
2. Sees one quote and its author straight away.
3. Presses "Another quote" and sees a different quote. Repeats as often as they like.

**The owner changes the list**
1. Edits the quotes file in the repo (adds, changes or removes a quote), in a PR.
2. CI checks that every entry has a quote and an author, and that no quote appears twice.
3. After the merge, the live site shows the new list within 10 minutes.

## 5. Requirements
Each requirement ends with the check that proves it.

### Visitors
1. **Random quote on load:** each page load shows one quote from the list, chosen at random, with its author under it. *Check: with JavaScript on, a quote and author are visible without any click; over 1,000 test loads every quote in the list appears at least once.*
2. **Another quote:** a button labeled "Another quote" replaces the shown quote with a different one, chosen at random from the rest of the list. *Check: in 1,000 test presses the new quote is never the same as the one before it, and every quote appears.*
3. **Readable on a phone:** the page works on a 375 px wide screen. *Check: at 375 × 667 px the quote, author and button are fully visible with no sideways scrolling; quote text is at least 18 px; the button is at least 44 × 44 px.*
4. **Fast:** the page is small and needs no outside service to show a quote. *Check: every file the page loads, fonts included, totals under 50 KB as transferred; it makes no requests to other sites; Largest Contentful Paint is under 1.5 seconds in Lighthouse's default mobile run (simulated slow 4G).*
5. **Keyboard and screen reader:** the button works from the keyboard, and a screen reader announces the new quote. *Check: Tab reaches the button, which shows a visible focus ring; Enter and Space both press it; the quote area is a polite live region; axe finds no violations.*
6. **Link preview:** sharing the link shows the site's name and a one-line description. *Check: the page has Open Graph `og:title` and `og:description` tags, and a link pasted into a chat app shows them.*
7. **Dark colors:** when the device is set to dark mode, the page uses dark colors. *Check: with `prefers-color-scheme: dark`, the background is dark and all text keeps at least 4.5:1 contrast; the same holds in light mode.*

### The owner
8. **One file holds the quotes:** the list is one plain data file in the repo, one entry per quote, each with the quote, its author, and its source. *Check: adding an entry to the file and merging makes it show up on the live site; no other file needs to change.*
9. **The list is checked:** CI fails a PR whose quotes file has an entry missing its quote, author or source, or the same quote twice. *Check: a test PR with each of those mistakes fails CI.*
10. **About 20 quotes to start:** the first version ships with about 20 quotes. *Check: the file has 18 to 25 entries.*

## 6. Design and UX
**Mockups:** [clickable canvas](https://claude.ai/artifact/Ge85SEjtWnAw8bJik3FrUj) (a private Claude artifact); PNG screenshots in [`mockups/`](mockups/README.md). The quotes in them are examples.

| Screen | What it shows |
|---|---|
| [Phone, light](mockups/phone-light.png) (clickable on the canvas) | The whole page at 390 px: quote, author, the "Another quote" button (press it in Play), and the repo link |
| [Phone, dark mode](mockups/phone-dark.png) | The same page in dark colors (open question 2) |
| [Desktop, light](mockups/desktop-light.png) | The page on a wide screen: the quote centered, with a wider column |

**Look:** one screen, nothing else on it. The quote is the biggest thing on the page, set in the device's own serif font (no downloaded fonts), in a column no wider than about 32 characters per line on phones and 60 on wide screens. On phones the quote and author line up on the left; on wide screens they are centered. The author sits under it, smaller, after a dash. The button sits below the author. No header, no menu, no footer links other than a small link to the repo.

**Motion:** the new quote fades in over about 200 ms. With "reduce motion" on, it just appears.

**Accessibility:** keyboard access, a visible focus ring, a polite live region for the quote, text contrast of at least 4.5:1, a button target of at least 44 × 44 px, and the page language set to English.

**Things a user never sees:** there's no sign-in, no settings, no empty state, and no error page. The list always has quotes, because CI won't let an empty or broken file merge.

## 7. Content
About 20 short inspiring quotes, each with its author and source, kept in one data file in the repo. Claude drafts the list from authors who died before 1930, using only quotes listed with a source on the author's Wikiquote page, and records that source next to each quote. The owner reviews the list in its PR and swaps any they don't like.

## 8. Hosting and sharing
- **Address:** https://hornof.github.io/random-quote/, on GitHub Pages, served from this public repo. On 2026-12-01 `hornof.github.io` had no user site and no custom domain, so the project site will live at exactly that address.
- **Public**, with no sign-in. **Cost:** free.
- **Link preview:** title and description only, no image.
- Options considered: GitHub Pages (chosen by the owner; free, already where the code lives). A Claude artifact was not considered further, because the owner named the address.

## 9. Not in this build
**Non-goals:** accounts, favorites, sharing buttons, quotes from an outside service or API, categories or search, more than one language, and working with JavaScript turned off.

**Future work:**
- *A link to one specific quote:* waits until someone wants to send a particular quote. Small: a quote number in the address.
- *A per-quote preview image:* waits because a plain text preview is enough for now. Medium: it needs an image for each quote, made at build time.

## 10. Risks and assumptions
- **Misattributed quotes:** many quotes passed around online are pinned to the wrong person. Using only sourced quotes, with the source recorded, avoids it (section 7).
- **Quote rights:** short quotes with their author are generally fine to show. Sticking to authors whose work is old enough to be public domain removes the question.
- **A reload can repeat the quote:** the "never twice in a row" rule applies to the button. A fresh page load is a new random pick, so it can match what the visitor saw last time. We assume that's fine.
- **Pages update time:** we assume GitHub Pages publishes within 10 minutes of a merge, which is typical.

## 11. Technical uncertainties
None. The PRD input lists none, and the one address question (whether `hornof.github.io` redirects to a custom domain) was checked directly on 2026-12-01: it doesn't.

## 12. Decisions so far
| Question | Decision |
|---|---|
| Where does it live? | GitHub Pages at https://hornof.github.io/random-quote/, public (PRD input; section 8) |
| Where do the quotes come from? | A list of about 20 kept in the repo, not an outside service (PRD input; sections 7 and 9) |
| Web fonts or the device's own? | The device's own fonts, so the page stays under 50 KB with no outside requests ([Decision 11](https://github.com/hornof/random-quote/pull/5#discussion_r4766082367); section 6, Look) |
| Who picks the quotes, and how are they checked? | Claude drafts about 20 from authors who died before 1930, each with a source from the author's Wikiquote page; the owner reviews them in the PR (owner, in chat, 2026-12-01; section 7) |
| Dark colors in this build? | Yes (owner, in chat, 2026-12-01; requirement 7) |
| Quote centered or left on phones? | Left on phones, centered on wide screens, as the mockups draw it ([Decision 12](https://github.com/hornof/random-quote/pull/5#discussion_r4766082373); section 6, Look) |

## 13. Open questions
None.
