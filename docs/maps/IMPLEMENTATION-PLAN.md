# Windows studio delivery checks

Keep Chart in the Atlas record. New fields are optional and validated. Preserve old IDs and legacy migration. Keep the desktop additions outside the narrow layout. Avoid storing camera or dock state in the vault.

| Stage | Owner | Acceptance evidence |
|---|---|---|
| Audit | Architecture and design | source-linked comparison and baseline tests |
| Rendering | Graphics | unchanged tiles reused, invalidated geometry removed, browser timings |
| Workspace | Design and interaction | screenshots at three sizes, safe focus, pan and select |
| Terrain | Graphics and architecture | stroke settings and masks survive reload |
| Assets | Graphics and architecture | distinct families, variation controls, pack compatibility |
| Editing | Interaction and architecture | selection, object search, layer order, undo and redo |
| Creation | Architecture | editable examples, blank custom dimensions and scale |
| Tactical | Architecture | grid and floors, doors, furniture and lighting remain editable |
| Finishing | Design and graphics | review actual rendered scenes and improve weak examples |
| Release | Architecture and QA | tests, production build, push workflow, installer integrity and updater check |

Use 16.7 ms per frame as a target. Separate cached camera frames from cold raster and from picker timings. Report platform and sample count. Keep the development version until release checks.
