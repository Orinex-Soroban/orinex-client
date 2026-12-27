# Contributing to `orinex-client`

`orinex-client` is the typed TypeScript client and Soroban contract binding
package for the Orinex `primary` escrow contract. It targets Soroban RPC and
`@stellar/stellar-sdk` contract clients only. Do not add Horizon, REST or
non-Soroban examples.

## Development workflow

1. Use Node.js `22.12.0` or newer.
2. Install the exact dependency graph:

   ```bash
   npm ci
   ```

3. Make one focused change.
4. Run the required checks:

   ```bash
   npm run typecheck   # tsc -p tsconfig.json --noEmit
   npm test            # vitest run
   npm run build       # tsc -p tsconfig.json
   ```

5. Commit one logical change and push it.
6. Open a pull request against `main`.

The only required CI status check is the workflow job named
**`Typecheck, test, build`** in `.github/workflows/ci.yml`. It runs typecheck,
tests and build on every push and pull request to `main`.

## Strict TypeScript rules

The project builds with `strict`, `noUncheckedIndexedAccess`,
`noImplicitOverride`, `noFallthroughCasesInSwitch`,
`useUnknownInCatchVariables`, `verbatimModuleSyntax` and `isolatedModules`.
Keep all of them enabled.

- Do not use `any` in public exports, exported types, function signatures or
  `.d.ts` output. Use `unknown` at input boundaries and narrow it with type
  guards.
- Use explicit return types on exported functions, methods and factories.
- Keep exported types immutable where possible (`readonly` fields,
  `Object.freeze`, `as const`).
- Prefer `type` imports for types (`import type { ... }`) because
  `verbatimModuleSyntax` is on.
- Do not use non-null assertions or unsafe casts to silence the compiler.
  Validate inputs and throw `RangeError` or `ContractError` instead.
- Do not add non-Soroban clients, REST helpers or stubs that return fake RPC
  data. All network calls go through `@stellar/stellar-sdk`'s contract client
  (simulation, signing, submission) or Soroban RPC.
- Keep `src/` free of test-only mocks. Put mocks in `tests/`.

## Tests

- Add or update tests for every behavior change.
- Tests use Vitest and live in `tests/`.
- Keep tests deterministic: no live testnet calls in unit tests. Mock the
  contract client or SDK boundary.
- Update `tests/abi.test.ts` when the contract surface, error codes or network
  manifests change.
- A change is not ready when `npm test` fails or when a test is skipped,
  weakened or deleted to hide a regression.

## Bindings sync from `orinex-core`

`orinex-core` is the source of truth for the contract ABI, error codes, Wasm
and deployments. This package must match the paired contract release.

When `orinex-core` tags a release:

1. Read the contract reference and `deployments/<network>.json` from that tag.
2. Update `src/bindings/primary.ts`, `src/types.ts`, `src/errors.ts` and
   `src/networks.ts` in the same pull request.
3. Update `src/bindings/README.md` if the update checklist changes.
4. Run `npm run typecheck`, `npm test` and `npm run build`.
5. Reference the `orinex-core` tag, the contract ID and the token ID in the
   pull request and in the release notes.

Never change an existing contract error code number. Codes are append-only.
See `src/bindings/README.md` for the detailed checklist.

## Commit conventions

Use Conventional Commits in the imperative mood:

```text
type(scope): short description
```

Common types:

- `feat` — a new feature
- `fix` — a bug fix
- `test` — tests only
- `docs` — documentation only
- `chore` — tooling, scripts, CI and package setup

Examples:

- `feat(client): add refundExpired wrapper`
- `fix(networks): validate contract id format`
- `test(errors): cover decoded ScVal contract errors`
- `docs(readme): document bindings sync flow`

Rules:

- One logical unit per commit.
- Stage specific files per commit. Do not use `git add .` or `git add -A`
  after the initial scaffold commit.
- Do not mix formatting, refactoring and behavior changes in one commit.
- Push after each commit when working on a branch that allows it.

## Pull requests

- Keep the change small and focused.
- Explain what changed and why.
- List the checks you ran: `npm run typecheck`, `npm test`, `npm run build`.
- Link the paired `orinex-core` release or issue when contract bindings change.
- Confirm that no secret keys, mnemonics or private RPC credentials are in the
  diff.

## Security

Do not report vulnerabilities in public issues. Follow
[`SECURITY.md`](SECURITY.md).
