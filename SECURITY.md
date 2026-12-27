# Security Policy

## Supported versions

| Version | Supported |
| :--- | :--- |
| `0.1.x` | Yes |
| `< 0.1.0` | No |

`orinex-client` targets Soroban RPC and typed contract calls only. It never
holds secret keys. Signers (`Keypair`, SDK `Signer`, or a SEP-43 callback) are
supplied by the caller at runtime.

## Reporting a vulnerability

Do not open a public issue for a security problem.

Report it through a private GitHub Security Advisory:

<https://github.com/Orinex-Soroban/orinex-client/security/advisories/new>

Include:

- the affected version or commit;
- the affected function or file;
- steps to reproduce, or a proof-of-concept that does not touch real funds;
- the impact you expect.

We aim to acknowledge a report within 3 business days and to ship a fix or a
mitigation plan within 14 days. We will credit reporters in the advisory and
in the release notes unless you ask us not to.

Please do not test against mainnet contracts or other people's accounts.

## Supply-chain and dependency disclosure

- `@stellar/stellar-sdk` is the only runtime dependency. It is pinned to an
  exact version in `package.json`, and `package-lock.json` is committed.
- CI installs with `npm ci`, so the lockfile is the only accepted dependency
  graph.
- The package has no install, preinstall or postinstall scripts.
- Every dependency change must be a separate pull request that states:
  - the package, the old version and the new version;
  - why the change is needed;
  - the lockfile diff and any new transitive dependencies;
  - the result of `npm run typecheck`, `npm test` and `npm run build`.
- Enforce `npm audit --audit-level=high` on dependency update pull requests.
  A failing audit must be fixed or disclosed in the pull request before merge.

## npm and GitHub Packages provenance

- Release artifacts are built from a tagged commit (`vX.Y.Z`) in CI, never
  from an uncommitted local tree.
- npm publishing, when enabled, must use npm Trusted Publishing (OIDC) or
  `npm publish --provenance` so npm records a signed provenance attestation.
- GitHub Packages publishing, when enabled, must run in GitHub Actions with
  `permissions: id-token: write` and `attestations: write`, and publish from
  the tagged commit.
- Consumers can verify the published package with:

  ```bash
  npm audit signatures
  npm view @orinex-soroban/client dist.attestations
  ```

- Until an npm or GitHub Packages release exists, consumers must depend on a
  pinned GitHub tag or commit archive (as `orinex-relay` and
  `orinex-console` do), not on a moving branch.
- Contract IDs and RPC URLs in `src/networks.ts` must match the
  `deployments/*.json` manifest in `orinex-core` for the paired contract
  release. A mismatch is a release blocker.
- The paired `orinex-core` release tag, contract IDs and `@stellar/stellar-sdk`
  version are recorded in every release body. See
  `scripts/release-v0.1.0.sh`.

## Contact

- Private advisory:
  <https://github.com/Orinex-Soroban/orinex-client/security/advisories/new>
- Maintainer: [@Deyanju23](https://github.com/Deyanju23)
- Organization: [Orinex-Soroban](https://github.com/Orinex-Soroban)
