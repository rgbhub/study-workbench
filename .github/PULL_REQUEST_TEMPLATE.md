## Summary

Describe the motivation for this change and link any related issues (`Closes #...`).

## Area Changed

- [ ] `pipeline/` (intake, lossless receiver, adapters, or tests)
- [ ] `study-vault/` (Obsidian plugin, course validators, or importers)
- [ ] `study-video-studio/` (Remotion engine, discipline packs, or render bridge)
- [ ] `.agents/skills/` or documentation

## Verification Checklist

- [ ] `npm test` passes locally (`study_flow.mjs` + `validate_text_course.mjs`)
- [ ] Python tests pass (`pipeline_unit.py` + `video_flow.py`)
- [ ] If touching `study-video-studio/engine/`, `npm run gen:root && npm run typecheck` passes with zero errors
- [ ] No hardcoded personal paths, API keys, `.env`, or `data.json` files are included
- [ ] Any user-state preservation behavior in `receive.mjs` or importers has regression test coverage
