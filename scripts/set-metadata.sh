#!/usr/bin/env bash
# Set repository metadata for Orinex-Soroban/orinex-client and print the
# branch protection settings required for Drips Wave review.
#
# Requirements:
#   - gh CLI installed and authenticated with admin access to the repository
#
# Usage:
#   ./scripts/set-metadata.sh
#
# This script updates repository topics. It does NOT change branch protection:
# that is a manual step (or an admin API call) because it affects merges.

set -euo pipefail

REPO="${REPO:-Orinex-Soroban/orinex-client}"
BRANCH="${BRANCH:-main}"

# Required CI status check.
# Source of truth: .github/workflows/ci.yml
#   workflow: CI
#   job id:   verify
#   job name: "Typecheck, test, build"
# The status check name is the job NAME, not the job id.
REQUIRED_CHECK="Typecheck, test, build"

TOPICS=(
  "stellar"
  "soroban"
  "typescript"
  "sdk"
  "client-bindings"
  "orinex"
)

echo "Setting topics on $REPO…"
for topic in "${TOPICS[@]}"; do
  gh repo edit "$REPO" --add-topic "$topic" >/dev/null
  echo "  + $topic"
done

echo
echo "Topics now set on $REPO:"
gh repo view "$REPO" --json repositoryTopics --jq '.repositoryTopics[].name' || true

echo
cat <<EOF
Branch protection for $REPO (branch: $BRANCH)
==================================================

Configure this in GitHub:
  Settings -> Rules -> Rulesets -> New branch ruleset
  (or Settings -> Branches -> Add branch protection rule)

Target branch:
  $BRANCH

Required settings:
  [x] Require a pull request before merging
      [x] Require approvals: 1
      [x] Dismiss stale pull request approvals when new commits are pushed
  [x] Require status checks to pass before merging
      [x] Require branches to be up to date before merging
      Required status check:
        - "$REQUIRED_CHECK"
  [x] Require linear history
  [x] Do not allow force pushes
  [x] Do not allow deletions
  [x] Restrict who can dismiss pull request reviews

Notes:
  - "$REQUIRED_CHECK" is the job name in .github/workflows/ci.yml
    (workflow: "CI", job id: "verify"). Do not use "verify" or "CI".
  - The check runs on push and pull_request events targeting $BRANCH.
  - Re-run this file's instructions if the CI job name changes.

Reference API call (replace the JSON as needed; admin token required):

  gh api -X PUT "repos/$REPO/branches/$BRANCH/protection" \\
    -H "Accept: application/vnd.github+json" \\
    --input - <<'JSON'
  {
    "required_status_checks": {
      "strict": true,
      "contexts": ["$REQUIRED_CHECK"]
    },
    "enforce_admins": false,
    "required_pull_request_reviews": {
      "required_approving_review_count": 1,
      "dismiss_stale_reviews": true
    },
    "restrictions": null,
    "required_linear_history": true,
    "allow_force_pushes": false,
    "allow_deletions": false
  }
JSON
EOF
