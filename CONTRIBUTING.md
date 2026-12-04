# Contributing to Atmos Wallpaper

Thank you for your interest in contributing to Atmos Wallpaper!

## Development Workflow

1. Fork the repository and create a feature branch from `main` (e.g., `feat/aurora-ribbons` or `fix/ultrawide-trees`).
2. Install dependencies with `npm install`.
3. Run the dev server with `npm run dev`.
4. Before opening a Pull Request, make sure all checks pass:
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```

## Commit Convention

Please use [Conventional Commits](https://www.conventionalcommits.org/):

- `feat:` new feature (e.g. `feat: add lighthouse ridge landmark`)
- `fix:` bug fix (e.g. `fix: align pine trunks on steep slopes`)
- `docs:` documentation updates
- `chore:` tooling, CI, or dependency updates

## Keeping the Engine Pure

Keep `src/engine/` free of DOM/React dependencies so procedural generation stays fast, deterministic, and easy to unit-test and reuse in the upcoming Tauri desktop app.
