# .gitignore Design Spec

> Date: 2026-07-16
> Topic: Supplement .gitignore for root + card-games/

## Goal

Update root `.gitignore` and create `card-games/.gitignore` to exclude build artifacts, dependencies, and process files from the code repository.

## Design

### Root `.gitignore` (update existing)

Keep `card-games/` (user confirmed), add standard Node.js + project-specific exclusions with category comments:

```gitignore
# Game packages (kept private)
card-games/

# Dependencies
node_modules/

# Build output
dist/
framework/engine/dist/

# Desktop release artifacts
*.dmg
*.exe
*.app

# Cache
.cache/

# macOS
.DS_Store

# Environment & secrets
.env
.env.*

# Logs
*.log

# Temp files
*.tmp
*~

# Superpowers working files
.superpowers/

# Recycle bin (safe-delete)
.RecycleBin/
```

### `card-games/.gitignore` (new)

Excludes per-game build artifacts and generated files:

```gitignore
# Generated ESM build output
*/config/dist/

# Generated card pool mirror
*/config/cards.data.mjs

# Dependencies (if per-game)
node_modules/

# macOS
.DS_Store

# Logs
*.log

# Temp files
*.tmp
*~
```

## Non-Goals

- No changes to `card-games/` exclusion in root .gitignore (stays ignored).
- `docs/superpowers/` stays tracked (user confirmed it should be in repo).

## Verification

- Root `.gitignore` contains all categories listed above.
- `card-games/.gitignore` exists and contains per-game exclusions.
- `card-games/` still ignored by root `.gitignore`.
