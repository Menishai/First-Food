# Food photo replacements

These photos contradict the app's own safety text, show the wrong food, or carry brand labels. Replace each file in `public/images/` **with the same file name** — no code change is needed.

## Spec for every image

- 1200 × 750 px (16:10), JPEG quality 80, under 200 KB. Optional WebP copy with the same name.
- One style for the whole set, matching the best existing photos (f3, f6, f10, f34): warm natural window light, 45° angle, light oak table, cream linen napkin, small white ceramic baby bowl or plate, bamboo baby spoon.
- Show the food **as the app tells parents to serve it at 6–9 months**, not raw produce.
- No brand names, logos, readable labels, people's faces, or other foods that are unsafe for babies (whole nuts, whole grapes, granola, popcorn, honey).
- Keep a licence record for each file in `public/images/credits.json` (source, licence, date).

## Shot list

Priority 1 contradicts the safety text. Priority 2 shows the wrong food or a brand. Priority 3 is quality.

| File | Food | Problem now | New photo |
| --- | --- | --- | --- |
| f44.jpg | מלפפון | Round slices, which the app says never to serve | Peeled cucumber, finely grated, in a small white bowl; one peeled long spear beside it |
| f45.jpg | חמאת שקדים / אגוזים | Whole almonds around the jar | Porridge in a baby bowl with a swirl of thinned nut butter; plain unlabelled jar behind |
| f35.jpg | יוגורט טבעי | Granola and nuts on the plate | Plain white yogurt in a small bowl, bamboo baby spoon, a little mashed banana on the side |
| f17.jpg | פפאיה | Unripe green papayas on the tree | Ripe orange papaya, seeds removed, mashed in a bowl and a soft strip beside it |
| f16.jpg | מנגו | Unripe mangoes on the tree | Ripe mango, peeled, mashed in a bowl and one long soft strip |
| f12.jpg | אגס | Unripe pears on the tree | Steamed peeled pear purée in a bowl, half a ripe pear beside it |
| f25.jpg | חמאת בוטנים | Branded "Creamy" jar | Peanut butter thinned with water in a baby bowl; plain unlabelled jar |
| s3.jpg | כמון | Topaz and Ducros jars | Small ceramic dish of ground cumin, a pinch on a wooden spoon |
| f1.jpg | בטטה | Pale tubers, not orange sweet potato | Smooth orange sweet-potato mash in a bowl, half a roasted sweet potato beside it |
| f22.jpg | עדשים (כתומות) | Mixed brown, green and red lentils | Smooth red-lentil purée in a bowl, a few dry red lentils in a small dish |
| f20.jpg | הודו (אדום) | Whole roast turkey under heat lamps | Finely minced cooked turkey mixed into vegetable purée |
| f21.jpg | בקר | Raw meat in supermarket packs | Slow-cooked beef, shredded very fine, mixed with mashed vegetables |
| f27.jpg | דג | Unclear plate | Flaked, boneless cooked white fish in a baby bowl |
| f41.jpg | טופו (סויה) | Not recognisable as tofu | Soft tofu, steamed, in small soft cubes and mashed |
| f38.jpg | תות שדה | 350 × 286 px, blurry | Ripe strawberries, one cut lengthwise into quarters, one mashed |
| f13.jpg | בננה | Coins on the board | Mashed ripe banana in a bowl, and half a banana split lengthwise into three spears |

## New foods without a photo yet (added in Phase 3)

These show their emoji until a photo exists. Add the file, then add `image: "/images/<id>.jpg"` to the food in `src/data.ts`.

| File | Food | New photo |
| --- | --- | --- |
| f50.jpg | במבה (בוטנים) | A few Bamba puffs softened into a smooth mash in a baby bowl, two dry puffs beside it, no packaging |
| f46.jpg | אגוזי מלך | Finely ground walnut powder stirred into porridge; no whole or chopped walnuts in view |
| f47.jpg | קשיו | Smooth cashew butter thinned and swirled into porridge; plain unlabelled jar |
| f48.jpg | פיסטוק | Finely ground unsalted pistachio sprinkled over yogurt; no whole nuts in view |
| f49.jpg | אגוזי לוז | Finely ground hazelnut stirred into porridge; no whole nuts, no chocolate spread |

## Prompt template (for an image model)

Replace the bracketed part with the "New photo" text above:

> Food photograph for a baby-feeding app. [New photo]. Warm natural window light, 45-degree angle, light oak table, cream linen napkin, small white ceramic baby bowl, bamboo baby spoon. Clean, calm, realistic, shallow depth of field. No text, no labels, no logos, no people, no nuts, no grapes, no honey.

Check every generated image against the food's preparation text in `src/data/foodDetails.ts` before committing it.
