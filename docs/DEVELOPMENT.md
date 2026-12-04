# Development workflow

**`main`** is the release branch and the GitHub Pages source. **`dev`** is
the shared integration branch. Reuse `dev` for development, keep individual
changes scoped and linked to issues, and promote verified work from `dev`
to `main` through a pull request. Use local topic branches when helpful;
do not leave extra remote branches standing. Release from an explicitly
verified commit. Historical work remains in commit history or recovery tags.

Regression and native build workflows run on both branches. Native Pages
publishing remains independent of CI, and simulation does not establish
physical behavior. The [historical branch audit](BRANCH_AUDIT.md) is retained
for provenance; it is not the current branching policy.

Browser markup lives in `simulator/index.html`, styles in
`simulator/styles.css`, and the entry point in `simulator/app.js`.
The [web flasher](BROWSER_FLASHER.md) is separate from the local GPStar
bridge and has no equipment network access.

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
