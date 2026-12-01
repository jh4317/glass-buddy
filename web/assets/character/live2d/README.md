# Live2D model folder

**Default model:** Live2D's official sample **Haru**, loaded from jsDelivr
(`Live2D/CubismWebSamples`). Her emotion/motion mapping and framing live in
`mappings/Haru.json`. Haru is sample data under the Live2D Free Material License —
check its terms before using her in a released app.

Remote models look for a mapping at `mappings/<ModelName>.json`; local models can
instead put an `emotions.json` next to their `.model3.json`. `layout.crop` controls how
much of a full-body model is shown (0.55 = head to thighs).

Put a Cubism 3/4 model here, for example:

```
assets/character/live2d/
  model.model3.json      ← default path the app tries
  model.moc3
  textures/...
  motions/...
  expressions/...
  emotions.json          ← optional emotion/motion mapping (see js/character/live2d.js)
```

Or open **Settings → Buddy style → Live2D** in the app and paste a URL to any `.model3.json`.

- Free sample models (Hiyori, Haru, etc.) can be downloaded from Live2D's official sample page. Check the
  sample-data license before you ship anything with them.
- Cubism Core is loaded from Live2D's CDN and is covered by the Live2D Proprietary Software License.
- If the model fails to load, the app falls back to the 2D sprite buddy automatically.
