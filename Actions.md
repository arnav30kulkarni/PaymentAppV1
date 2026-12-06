# Setting up GitHub Actions

CI workflows for this project go in `.github/workflows/`. GitHub runs the `.yml` and `.yaml` files there. Deployment (CD) is not set up yet.

## 1. Create the workflow file

From the repository root:

```bash
mkdir -p .github/workflows
touch .github/workflows/ci.yml
```

The path must be exactly `.github/workflows/` at the repository root.

## 2. Start with a minimal workflow

Put this in `ci.yml` to confirm Actions runs before adding the real jobs:

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v6
        with:
          node-version: 22
          cache: npm
          cache-dependency-path: frontend/package-lock.json
      - run: npm ci --prefix frontend
      - run: npm run lint --prefix frontend
```

Check the [checkout](https://github.com/actions/checkout) and [setup-node](https://github.com/actions/setup-node) pages for the current major versions.

## 3. Push and check the run

```bash
git switch -c ci/setup
git add .github/workflows
git commit -m "ci: add initial workflow"
git push -u origin ci/setup
```

Open a pull request into `main`, then watch the run in the repository's **Actions** tab or in the pull request's checks. Pushing the branch alone does not trigger this workflow, because `push` is limited to `main`.

If nothing runs, check that Actions is enabled under **Settings → Actions → General**.

## 4. Add the remaining jobs

| Job | Commands | Ready now? |
|---|---|---|
| Lint | `npm run lint --prefix frontend` | Frontend only; the backend has no lint script |
| Unit test | `npm run test:unit --prefix backend`, `npm test --prefix frontend` | No, tests and scripts must be added |
| Integration test | `npm run test:integration --prefix backend` | No, tests and scripts must be added |
| Security audit | `make audit` | Yes |
| Build | `make build` | Yes |

Each job runs on a fresh machine, so each one needs its own checkout, Node setup and `npm ci` (in `backend`, `frontend` or both, matching its commands). Use `needs:` to make one job wait for another.

## 5. Require the checks before merging

After the jobs have run at least once, add a branch ruleset or branch protection rule for `main` that requires a pull request and passing status checks.

## Should `.github/workflows` be in `.gitignore`?

**No. Commit it.** GitHub only runs workflow files that are in the repository, so an ignored workflow never runs. Committing it also keeps a history of changes and lets them be reviewed like other code.

Committing a workflow does not let everyone change it:

- Anyone who can read the repository can see it.
- Only people with write access can push changes to this repository.
- Others can propose changes through a pull request from a fork. A `pull_request` run can use the workflow as edited in that pull request, so review changes to this folder before approving a run or merging.

To keep control of workflow edits:

- Protect `main` as in step 5.
- Add a `.github/CODEOWNERS` file with `/.github/ @your-github-username`, and require code owner review in the same rule.
- Keep `permissions: contents: read` unless a job needs more.
- Never write secrets in workflow files. Store them under **Settings → Secrets and variables → Actions**.
- Avoid the `pull_request_target` trigger unless you understand its risks: it can expose secrets to code from forks.
