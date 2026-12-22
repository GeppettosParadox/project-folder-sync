# Benchmarks — v0.11.0
> Baseline v0.11 reference. See [0.12 release validation](RELEASE_VALIDATION.md) for changes and current test/build status.

**Measured 2026-12-22, Linux x64.** These are actual local-engine measurements, not an estimate of Google Drive transfer speed, desktop startup, network bandwidth or production hardware performance.

## Method

Three independent trials for each scenario (nine total). Every trial creates separate disposable local/cloud/config directories under the OS temporary directory. Synthetic, deterministic files are created before timing. The cloud endpoint is an ordinary local folder, and node_modules is excluded.

| Scenario | Included files | Per file | Included local bytes | Excluded local bytes | Changed files in delta |
|---|---:|---:|---:|---:|---:|
| small-source | 100 | 4,096 | 409,600 | 1,638,400 | 10 |
| medium-source | 500 | 4,096 | 2,048,000 | 1,638,400 | 50 |
| large-assets | 8 | 2,097,152 | 16,777,216 | 1,638,400 | 1 |

Each scenario also includes 200 excluded files of 8 KiB apiece in node_modules. The delta modifies disjoint files on local/cloud sides (alternating sides; one change on local for the large-assets scenario).

1. Initial preview hashes source and empty destination; verifies no destination files created.
2. Initial apply re-scans with the exact preview fingerprint; copies, verifies and saves state.
3. Unchanged preview rehashes both complete endpoints.
4. Delta preview detects eligible one-sided edits; delta apply includes verified overwrite backups and state saves.
5. Analytics measures metadata, including excluded subtree sizes. Independent post-run validation checks matching counts, backup manifest count and skipped dependency folder.

Fixture creation, cleanup, and independent validation are outside time windows. Timing uses Node performance.now(), direct engine calls with no-op logging; it excludes server polling, HTTP, UI, persistent journal, provider upload/hydration and network. No manual cache clearing or warmup pass was used; trial order is fixed. Three trials are insufficient for a reliable p95/p99.

## Host and runtime

- Node v24.24.0; linux x64; kernel 6.18.64.
- Visible CPU: AMD EPYC 9V74 80-Core Processor; 9 logical CPUs visible; 9.73 GiB reported system memory.
- Shared execution environment; actual CPU allocation, file system cache and storage-device characteristics are not established. Host-reported memory is not process peak RSS. No CPU or RAM performance claims.

## Measured results

Median milliseconds (min–max in parentheses), three trials each. Lower is faster.

| Workload | Initial preview | Initial apply | Unchanged preview | Delta preview | Delta apply | Storage analytics |
|---|---:|---:|---:|---:|---:|---:|
| small-source | 59.5 (43.0–60.0) | 385.9 (318.8–419.5) | 74.8 (63.4–146.4) | 82.5 (50.4–83.1) | 120.7 (88.9–157.6) | 24.1 (20.1–29.3) |
| medium-source | 119.9 (105.8–488.8) | 1185.9 (1012.0–2914.8) | 220.0 (220.0–412.2) | 221.9 (207.9–366.3) | 423.4 (381.1–576.1) | 38.0 (34.0–68.4) |
| large-assets | 17.6 (17.3–31.8) | 153.1 (132.2–240.0) | 47.5 (37.9–73.6) | 32.9 (31.1–40.8) | 64.7 (62.9–209.4) | 7.2 (6.9–7.8) |

All nine trial assertions passed. Measured local logical excluded footprint: 1,638,400 bytes per scenario (200 × 8 KiB); zero excluded files copied. This is **not** a measurement of remote quota or storage savings.

## Interpretation

- Workload with 500 small files incurred a higher median initial apply time than 100 small files. Many small files can be more expensive than a few larger files due to per-file IO, hash checks and whole-state checkpoint serialization.
- No-change preview is not free: it hashes both sides again. The current engine is not a filesystem-watch event stream or incremental hash cache.
- Delta apply includes a verified backup for each replaced destination. Its cost should not be compared directly to a simple file copy.
- Timings vary materially between trials. This data is a baseline for comparable future runs, not an SLA or evidence of faster performance than other sync applications.

## Reproduce

From the v0.11 repository root, after copying the benchmarks folder from this documentation bundle:

```sh
node benchmarks/sync-benchmark.mjs > benchmarks/latest.json
```

The script creates no files inside linked project directories, uses isolated temporary fixtures, verifies the results and deletes its own temporary root in a finally block. If running from the docs bundle instead, set PFS_SOURCE_DIR to the absolute source directory (PowerShell: $env:PFS_SOURCE_DIR = "C:\path\to\source").

Raw evidence: [JSON](../benchmarks/results-v0.11.json), [CSV](../benchmarks/results-v0.11.csv), [benchmark script](../benchmarks/sync-benchmark.mjs).

## Next benchmark matrix (not yet measured)

| Scenario | Measurement |
|---|---|
| 10k/100k files and deep nesting | Scan duration, apply duration, peak process memory, baseline bytes |
| Multi-GB assets and constrained disk | Latency, bytes written, backup expansion, refusal behavior |
| Concurrent pairs / rapid edits | Throughput, conflict rates, stop latency, consistency |
| Windows, macOS, Linux local disk | Same fixture and runtime version; capture filesystem and hardware |
| Provider mirror, cloud on-demand and offline | Download hydration volume, cloud-client completion, failure handling separately |
| Browser/desktop startup and resizing | cold/warm time to usable, layout assertions and accessibility |
| Crash injection and short disk failures | preserved bytes, stale locks, partial state/recovery |

Use at least 20 trials for distribution estimates, report median and percentiles with methodology, test cold/warm caches separately, collect process-level resource usage, keep source version and fixtures fixed. Set performance budgets only after obtaining platform-specific baselines.
