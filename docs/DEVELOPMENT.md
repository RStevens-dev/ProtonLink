# Development workflow

- **`dev`** is where the project combines and tests changes. Keep each change
  focused and link it to a GitHub issue. Leave the issue open until you can
  record what you checked and what happened.
- **`main`** is the release branch and the source for the public GitHub Pages
  site. Bring verified changes over from `dev` in a pull request. A merge can
  update the public site. Release only from an explicitly verified, approved
  commit; do not use release tags for tests.
- You can use temporary branches on your own machine. Keep only `main` and
  `dev` as standing branches on GitHub. The
  [historical branch audit](BRANCH_AUDIT.md) records the old setup.

The automated simulator and native build checks run on both branches. Passing
them does not prove the watch works on physical equipment, and GitHub Pages
publishes independently of these checks.

The browser simulator uses `simulator/index.html`, `simulator/styles.css`,
and `simulator/app.js`. The [web flasher](BROWSER_FLASHER.md) does not use
the bridge or connect to GPStar over the network.

## Local checks

Use Node 22 to match GitHub Actions. Run these from the repository root:

```sh
npm test
python3 -m unittest discover -s tests
npm install --no-save --package-lock=false @playwright/test
npx playwright install chromium
npx playwright test tests/browser.spec.mjs --workers=1
```

The GitHub runner also installs Chromium's system libraries. For artwork,
watch builds, and Mac smoke tests, see [generating the artwork](ASSET_DRIVEN_UI.md#generate-and-edit-the-artwork)
and the [firmware guide](../firmware/README.md).

## GPStar contract checks

The automated tests compare the native PUT routes and a sample status response
with GPStar Core v6.2.2, commit `1a5601b7aaacd6839ed4423051ddc08680303b44`.
To do the same check locally, run the following against a checkout of that
commit:

```sh
python3 tests/check_gpstar_contract.py /path/to/GPStar-Core-Source
```

The browser and native smoke tests read the same example status response.
The v6.2.2 example uses representative values; the legacy Gen 1 fixture was
captured from real equipment.

When updating the GPStar reference, read how it handles each route and reports
status, not just the route list. A response can acknowledge a stream request
without applying it because GPStar is filtering rapid changes or blocking
a capability. Keep an acknowledgement distinct from a confirmed change.


### Native Workshop reconnect rehearsal

The Workshop workflow boots a compiled design twice in the ESP32-S3 emulator.
The first run stays offline. The second uses a disposable flash copy with a
synthetic Wi-Fi profile pointing only to a local HTTP fixture. It checks that a
short touch sends nothing, an interrupted hold does not resume when status
recovers, and a sent request with no acknowledgment is not replayed. A fresh
hold afterward must send exactly one new request. The proof includes observed
request timings, not the flash copy or test settings.

This is an emulated watch and fixture, not validation of a physical watch,
real rig, or radio reconnect. Physical evidence remains in #35.
