# Contributing

## Development workflow

1. Install dependencies with `npm ci`.
2. Make your change.
3. Run the checks:

   ```bash
   npm run typecheck
   npm test
   npm run build
   ```

4. Open a pull request against `main`. CI runs typecheck, tests and build.

## Commit conventions

Use Conventional Commits, one logical change per commit:

- `feat:` a new feature
- `fix:` a bug fix
- `test:` tests only
- `docs:` documentation only
- `chore:` tooling, CI and package setup

Write the subject in the imperative mood, for example
`feat: add createClient factory`. Keep commits focused; do not mix unrelated
changes in one commit.

## Bindings

Contract bindings in `src/bindings/` must match the deployed `orinex-core`
contract ABI. See `src/bindings/README.md` for the update checklist.

## Pull requests

- Keep the change small and focused.
- Update tests and docs with the code.
- Make sure `npm run typecheck`, `npm test` and `npm run build` pass.
