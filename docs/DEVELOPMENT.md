# Development workflow

Production main is branch-published. Develop is integration only. Create feature or fix branches from develop; open one PR per batch; require regression and browser smoke checks before merging. Release via a separate reviewed develop-to-main PR. Repository branch protection must be configured by the owner; no claim it is currently enabled. Native Pages publishing does not gate on CI. Hardware behavior is not validated by simulation.

Batch 1 adds local telemetry freshness, link recovery polling, command outcome classification (telemetry receipt is not proof of actuation), quality metrics, configuration backup/restore, scenario runner, native-size preview, layout inspection and browser smoke tests. No external equipment changes.

## GPStar contract checks

CI checks the native PUT route paths and the representative status fixture against GPStar Core v6.2.2 at commit `1a5601b7aaacd6839ed4423051ddc08680303b44`. To run this check locally, pass a checkout of that revision to `python3 tests/check_gpstar_contract.py /path/to/GPStar-Core-Source`. The browser and native smoke tests decode the same source-derived fixture. The legacy Gen 1 fixture remains a physical capture, while the v6.2.2 fixture uses representative values.

When updating the upstream revision, inspect route handlers and status serialization as well as the route registrations. Verify that an HTTP acknowledgement and an observed change are treated separately. GPStar can acknowledge a stream request that its debounce or capability checks suppress.
