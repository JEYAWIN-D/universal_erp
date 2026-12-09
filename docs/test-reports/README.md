# Test Reports Directory

Every phase gate and release test run stores its structured test record here following the Part 10 format:

- **Columns:** `Test ID` | `Module` | `Scenario` | `Preconditions` | `Data` | `Steps` | `Expected` | `Actual` | `Pass/Fail` | `Severity` | `Evidence` | `Defect ID` | `Retest Status`
- **Severity:** `S1` (data loss/leak/wrong money), `S2` (broken core workflow), `S3` (workaround exists), `S4` (cosmetic).
- **Release Gate:** Zero open `S1` or `S2` defects.
