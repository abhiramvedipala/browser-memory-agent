# Failure analysis

Five cases from the benchmark records (`results/bench.jsonl`). Mutations are seeded, so `npm run failures` replays them and regenerates the screenshots and score dumps in `docs/failures/`. All use `semantic-minilm` with the frozen thresholds (minScore 0.59, minMargin 0.115, verifyMin 0.8).

## The short version

- The two wrong-element actions of `semantic-minilm` in the whole benchmark (one at medium, one in the reorder-only runs) did **not** come from the semantic strategy. Both came from the **css stage**: a positional selector hit a sibling, and the check meant to catch that passed it.
- The same check **rejects correct selectors** when text changes. On the synonym-only runs `css-only` completed every replay, while the full chain failed 49 of 60.
- One cosine threshold cannot do both jobs: the wrong siblings scored 0.834 and 0.881 against the recorded element, higher than the right "Add to basket" against "Add to cart" (0.798).

## 1. Reordered results: the wrong book (role-only succeeded, semantic did not)

Reorder only, seed 102, `bookshop-dune-fiction`, step 4: click the link "Dune".

![Dune Messiah chosen instead of Dune](failures/1-reorder-wrong-book.png)

| candidate | semantic score | cosine |
|---|---|---|
| Dune (correct) | 0.721 | 0.769 |
| Dune Messiah (chosen) | 0.592 | 0.876 |
| Home | 0.302 | 0.323 |

**Why.** The recorded CSS path is positional, so after the reorder it pointed at the other result. The chain verifies a CSS hit by name, label, or identity cosine of at least `verifyMin`; "Dune Messiah" scored 0.834 and passed. The semantic stage would have ranked "Dune" first but was never asked. `role-only` found the one link named exactly "Dune" and succeeded.

**What would fix it.** Try the exact role and name match before positional CSS, or accept a positional CSS hit only if semantic scoring also ranks that element first.

## 2. Medium mutations: "Vegetarian" ticked instead of "Vegan"

Medium, seed 101, `recipes-vegan-pasta`, step 3.

![Vegetarian checkbox chosen](failures/2-medium-wrong-checkbox.png)

| candidate | semantic score | cosine |
|---|---|---|
| Vegan (correct) | 0.947 | 1.000 |
| Vegetarian (chosen) | 0.599 | 0.888 |
| Gluten-free | 0.454 | 0.613 |

**Why.** Same mechanism as case 1: reordered checkboxes, positional CSS, and two names that are close in embedding space (0.881). The correct element had an identical name and was a far better semantic match.

**What would fix it.** As above. This is the worst kind of failure, because the run carries on with the wrong filter.

## 3. Synonym: the right selector was thrown away

Synonyms only, seed 100, `bookshop-dune-fiction`, step 5: "Add to cart" now reads "Add to basket". `css-only` succeeded.

![Add to basket refused](failures/3-synonym-right-css-rejected.png)

| candidate | semantic score | cosine |
|---|---|---|
| Add to basket (correct) | 0.552 | 0.798 |
| Cart | 0.248 | 0.471 |
| Back to results | 0.164 | 0.311 |

**Why.** The recorded `data-testid` still matched exactly the right button, but its identity cosine (0.798) is just under `verifyMin`, so the hit was rejected. The semantic stage then picked the right button with a huge lead and refused it too, because 0.552 is below `minScore`. A synonym loses the exact-name bonus, and a button has no label or placeholder, so those two bonuses can never be earned but still sit in the denominator. The score for such targets has a lower ceiling than the threshold assumes.

**What would fix it.** Trust `id` and `data-testid` matches more than positional paths; normalise the score only over the bonuses the target can earn; accept a very large margin at a slightly lower score.

## 4. Synonym on a menu heading: refusing was right

Synonyms only, seed 102, `docs-client-notes`, step 2: the sidebar section "API".

![Menu section refused](failures/4-synonym-summary-tie.png)

| candidate | semantic score | cosine |
|---|---|---|
| Handbook | 0.495 | 0.690 |
| Reference | 0.483 | 0.668 |
| Interfaces | 0.471 | 0.645 |
| Errors | 0.445 | 0.596 |

**Why.** "API" had become "Interfaces", and a short menu heading gives the model very little to work with. The correct element ranked third and the top two were wrong, so the refusal prevented a wrong click. Again the positional CSS hit was correct (`css-only` succeeded) and was rejected.

**What would fix it.** Not a lower threshold. Position in the tree is the useful signal here, so it should count when text similarity cannot decide. The optional model tie-break would not help as built, since it only sees the top three and the answer is third.

## 5. Heavy mutations: a decoy field wins half the argument

Heavy, seed 100, `helpdesk-billing`, step 3: fill "Contact email". Both baselines failed too.

![Email field refused](failures/5-heavy-margin-refusal.png)

| candidate | semantic score | cosine |
|---|---|---|
| Email (correct) | 0.589 | 0.868 |
| Email (alternate) (decoy) | 0.574 | 0.840 |
| Your name | 0.488 | 0.677 |

**Why.** The label was rewritten and a decoy with a similar name was inserted beside it. The lead of 0.015 is far below `minMargin`, and the score is a hair under `minScore`. Refusing is the intended behaviour: a 0.015 lead is a coin toss.

**What would fix it.** Features that separate a decoy from the real field (whether it has a visible label element, whether it is required), or the model tie-break over the two.

## What I did not do

I did not change the thresholds or the scoring after seeing these cases. They come from the benchmark seeds, and tuning on them would make the next numbers meaningless. Each fix above needs new tuning seeds and fresh benchmark seeds (D17).
