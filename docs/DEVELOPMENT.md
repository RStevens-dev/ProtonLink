# Development workflow

Production main is branch-published and is the sole permanent development branch. Create focused temporary feature, fix or cleanup branches from main and open pull requests to main. Require appropriate regression and native build checks before merging, then delete the merged branch. Preserve recovery points with tags, not standing branches. Release from an explicitly verified commit. Repository branch protection and automatic deletion of merged branches must be configured by the owner; no claim they are enabled. Native Pages publishing does not gate on CI. Hardware behavior is not validated by simulation.

The public cleanup uses small, independently reviewed PRs. Branch directly from current main; the historical cleanup is recorded in the [branch audit](BRANCH_AUDIT.md). See the [2.0 roadmap](ROADMAP.md). Browser markup lives in simulator/index.html, styles in simulator/styles.css and the application entry point in simulator/app.js; existing feature modules remain in place. The local bridge serves these assets without widening its equipment command allowlist.

## Local checks

From the checkout root:

```sh
npm test
python3 -m unittest discover -s tests
npm install --no-save --package-lock=false @playwright/test
npx playwright install chromium
npx playwright test tests/browser.spec.mjs --workers=1
```

Use Node 22 to match CI. Browser CI installs Chromium's system dependencies on
the runner. For native artwork generation, watch builds, and Mac smoke testing,
see the [asset pipeline](ASSET_DRIVEN_UI.md#generate-and-edit-the-artwork) and
[firmware guide](../firmware/README.md).

## GPStar contract checks

CI checks the native PUT route paths and the representative status fixture against GPStar Core v6.2.2 at commit `1a5601b7aaacd6839ed4423051ddc08680303b44`. To run this check locally, pass a checkout of that revision to `python3 tests/check_gpstar_contract.py /path/to/GPStar-Core-Source`. The browser and native smoke tests decode the same source-derived fixture. The legacy Gen 1 fixture remains a physical capture, while the v6.2.2 fixture uses representative values.

When updating the upstream revision, inspect route handlers and status serialization as well as the route registrations. Verify that an HTTP acknowledgement and an observed change are treated separately. GPStar can acknowledge a stream request that its debounce or capability checks suppress.
