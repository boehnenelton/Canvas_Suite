# Canvas_Suite_105 — Step 1: Core + Canvas_Flow (BEJSON 105 / Release 320)

Separate BEJSON 105 workspace created from `libraries_105` (Release 320) containing the single shared root `core/` and the first converted app (`apps/Canvas_Flow/`).

## Layout

```text
Canvas_Suite_105/
├── core/
│   ├── lib_bejson_canvas_core.js          # Release 320 Universal Canvas Core (105a.mfdb.bejson / MFDB 1.40)
│   ├── canvas_core_launcher.js            # BEJSON 105a offset-aware dynamic config loader & launch declarator
│   ├── bejson/                            # Release 320 BEJSON 105 Core JS library (15 modules + tests)
│   └── canvas/                            # Release 320 Canvas CLI, schemas, templates, errors & tests
├── apps/
│   └── Canvas_Flow/
│       ├── config/
│       │   ├── canvas_core_config.105a.bejson
│       │   └── canvas_core_config.js
│       ├── index.html
│       ├── js/
│       ├── css/
│       └── lib/Canvas_Flow/               # Release 320 BEJSON 105 Canvas_Flow library + CLI + tests
└── tests/
    └── test_suite_105_core_and_flow.js
```

## Launch & Verification

```bash
# Run verification suite
node tests/test_suite_105_core_and_flow.js

# Serve locally (Termux / desktop)
python -m http.server 8000
# Open http://localhost:8000/apps/Canvas_Flow/
```
