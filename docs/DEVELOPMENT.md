# Development workflow

Production main is branch-published. Develop has been fast-forwarded to the consolidated beta baseline and is available for future integration. During public cleanup, create focused branches from main and open PRs to main. Require appropriate regression and native build checks before merging. Release from an explicitly verified commit. Repository branch protection must be configured by the owner; no claim it is currently enabled. Native Pages publishing does not gate on CI. Hardware behavior is not validated by simulation.

The public cleanup uses small, independently reviewed PRs. During the beta integration, branch directly from the current main baseline; reconcile develop only after verifying its unique commits. See the [2.0 roadmap](ROADMAP.md). Browser markup lives in simulator/index.html, styles in simulator/styles.css and the application entry point in simulator/app.js; existing feature modules remain in place. The local bridge serves these assets without widening its equipment command allowlist.

## GPStar contract checks

CI checks the native PUT route paths and the representative status fixture against GPStar Core v6.2.2 at commit `1a5601b7aaacd6839ed4423051ddc08680303b44`. To run this check locally, pass a checkout of that revision to `python3 tests/check_gpstar_contract.py /path/to/GPStar-Core-Source`. The browser and native smoke tests decode the same source-derived fixture. The legacy Gen 1 fixture remains a physical capture, while the v6.2.2 fixture uses representative values.

When updating the upstream revision, inspect route handlers and status serialization as well as the route registrations. Verify that an HTTP acknowledgement and an observed change are treated separately. GPStar can acknowledge a stream request that its debounce or capability checks suppress.
