# Content editing reference

One UTF-8 JSON file per song (content/songs/<id>.json); file name must match id, slug is stable. Translation codes uk, ru, ro. The app chooses preferred available version by settings/fallback. No song numbers. Each version's sections have its own IDs, pairKey for aligned translations, type verse/chorus/bridge/intro/outro/other, optional number and lines. DefaultOrder is an array of section IDs (can repeat). Lyrics remain plain lines. ChordPro charts are separate strings per section keyed by the same section ID, e.g. [G]placeholder [C]line; do not reconstruct protected music. Original key, bpm, time signature and external HTTPS links are optional. Use published status only after authorization; drafts should stay local/private, never in a public repository or its history. Metadata optional except title, ID, slug, status, first publication date, valid categories array and section data. The visual editor handles ID generation, dates and structured import. Fixed categories must come from taxonomy/categories.json. Themes use taxonomy/tags.json. New theme labels should include UA/RO labels and unique ID. Public build rejects unknown tag IDs. Use same tag IDs across translations.

## Sample template (no real song lyrics)

```json
{
  "schemaVersion": 1,
  "id": "s-your-unique-id",
  "slug": "example-title",
  "status": "published",
  "dateAdded": "2026-12-25",
  "originalTitle": "Example",
  "authors": [],
  "composers": [],
  "categories": ["prayer"],
  "tags": [],
  "scripture": [],
  "translations": {
    "uk": {
      "title": "Назва пісні",
      "sections": [
        {"id":"uk-v1","type":"verse","number":1,"pairKey":"v1","lines":["[Enter authorized lyrics]"]}
      ],
      "defaultOrder":["uk-v1"]
    }
  }
}
```

Copyright metadata is informational, not a substitute for rights. Do not publish rights-unverified content merely because the build succeeds. Song links are /songs/<id>/<slug>/?lang=uk; the generated ID-only route also works.
