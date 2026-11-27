# Rennlli · رنلّي — Social Media Kit

Pattern, illustration and icons all grow from the logo's single line. The pattern is short, thick pieces of that line (dash, U, arch, S, ring, tilde, hook, small loop, dot), scattered tone on tone, the same as the Visual Language page of the brand guide. Three themes: **Ink** `#2F2629`, **Paper** `#F7F2EB`, **Sand** `#E4D3C1`. The pattern never sits behind text or the logo, and Spark orange shows up at most once per design.

| Folder | What's in it |
|---|---|
| `01-doodle-backgrounds/{ink,paper,sand}/` | Pattern backgrounds to use behind any post or story: story 1080×1920, post 1080×1350, square 1080×1080, landscape 1600×900 (PNG + SVG), plus a seamless 600 px tile (SVG) |
| `02-logo/profile/` | Profile pictures (mark only), 3 themes, 1080×1080. The circle crop keeps the mark whole |
| `02-logo/lockups/` | Arabic and English logos (mark + wordmark) on all 3 themes, 1080×1080 |
| `02-logo/highlight-covers/{ink,sand}/` | Instagram highlight covers: About, How, Soon, Wallet, Scan |
| `03-instagram/posts/` | The first 3 launch posts, 1080×1350. **Post them in order 1 → 2 → 3** (the profile shows them as 3 · 2 · 1) |
| `03-instagram/campaign/` | Campaign posts, 1080×1350. **Post them in order 01 → 06.** On the profile grid they show as 06 · 05 · 04 (top row) and 03 · 02 · 01, and each row reads as one piece: the top row is Ink with a Card-coloured ribbon, the bottom row is Sand with an Ink ribbon, and one bold meandering ribbon runs edge to edge through the three posts. The ribbon is joined at the edges of Instagram's 3:4 grid tiles, so it lines up exactly on the profile. Post 01 is a 2-slide carousel (slide 2 is the Ctrl + Z line) |
| `03-instagram/carousels/` | 3 connected carousels (3 slides each). One bold meandering ribbon runs unbroken from slide 1 to slide 3: **forgotten** (ink): remember, no story, never forget. **ctrl-z** (sand): what's gone, Ctrl + Z, stay in touch. **met-today** (paper): met today, stay in touch, never forget |
| `06-stories/campaign/` | Campaign stories, 1080×1920 (the Ctrl + Z line is split over frames 01 and 02) |
| `04-linkedin/campaign/` | Campaign posts, 1200×1200: met today, stay in touch, number but no story |
| `05-x-twitter/campaign/` | Campaign posts, 1600×900: remember, Ctrl + Z, never forget |
| `04-linkedin/` | Landscape post 1200×627 and square post 1200×1200 |
| `05-x-twitter/` | Post 1600×900 and profile header 1500×500 |
| `06-stories/launch/` | 5 launch stories: teaser → meet Rennlli → how it works → both ways → soon |
| `06-stories/share-frames/` | Story frames in 3 themes with a clear centre (860×1080 at x 110, y 470) to drop a post into |
| `index.html` | Preview of the whole kit |

## Editing
All designs come from `_build/build.mjs` (with Google Chrome installed):

```
node rennlli-social-kit/_build/build.mjs
```

Copy, colours and layout are in that one file. Logos come from `rennlli-logo-final/` and `rennlli-brand-guidelines/assets/`, the font from `Baloo_Bhaijaan_2Arabic/`, and the illustration from `rennlli-brand-guidelines/assets/illustration-exchange.jpg`.

## Campaign lines
The campaign lines have no full stop at the end of a sentence.

| Slug | Arabic | English line on the design |
|---|---|---|
| come-back | اللي راح… ممكن يرجع؟ / طيب، لو في طريقة تعمل فيها Ctrl + Z لعلاقاتك؟ | What's gone… could it come back? / What if your connections had a Ctrl + Z? |
| remember | بتتذكره؟ هو غالباً ناسيك. | You remember them? They've probably forgotten you. |
| met-today | مش عارف وين ممكن يوصلك شخص قابلته اليوم. | You never know where someone you met today could take you. |
| no-story | عندك رقم… بس ما عندك قصة؟ | You have their number… but not their story? |
| stay-in-touch | في حدا كان لازم تضل على تواصل معه. | There's someone you should have stayed in touch with. |
| never-forget | لو في طريقة ما تنسى حتى اللي ناسيك؟ | What if you never forgot, not even the ones who forgot you? |

Layout rule on every campaign design: Arabic headline right-aligned (RTL), English beneath it left-aligned (LTR) with extra space between them, the logo in the bottom-left corner, and a hand-drawn underline (a piece of the logo line) under the key words.

To render only some designs: `node rennlli-social-kit/_build/build.mjs --only=campaign`

## Copy used
- بطاقات أعمال. تجمع الناس. / Business cards. Connect people. (tagline from the brand guide; the Arabic is still marked "proposed")
- Product claims (wallet, no app, scan to save, send your card back) come from PRODUCT.md. No customers, numbers or handles were made up. Add the real account handle and launch date when they're set.
