# Havoc simulation benchmarks

Run `npm run benchmark` from the repository root. The original Havoc toolbar also offers **Settings → Engine lab → Benchmark** with the same seeded workloads. Each run discards 30 warm-up ticks and times 240 ticks, including scheduled inputs. Default size is 128 × 64, inactive is 1024 × 512 and four regions advances four independent 128 × 64 worlds in sequence. Seeds begin at 12345.

## Measured on the development runner

Intel Xeon Platinum 8573C, Node v24.24.0, single run. Times are milliseconds per simulation tick. The last three columns are sampled maxima every ten ticks and at the end. RSS includes the entire process and allocator history. Active cells count occupied cells in awake chunks plus burning supports outside them. The browser panel measures worker ticks, while these Node rows run in process.

| Scenario | Median | p95 | p99 | Max | Over 16.67 ms | Active cells | Awake chunks | RSS MiB |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Idle | 0.011 | 0.0488 | 0.0772 | 0.5797 | 0 | 0 | 0 | 49 |
| Forest fire | 0.5697 | 1.2393 | 2.0236 | 2.3056 | 0 | 1328 | 8 | 63.3 |
| River | 0.175 | 0.4852 | 0.728 | 2.4545 | 0 | 678 | 8 | 62.9 |
| Heavy rain | 0.4807 | 0.7783 | 0.9988 | 1.4545 | 0 | 4596 | 8 | 62.2 |
| Flood | 0.2768 | 0.5154 | 0.7591 | 2.0629 | 0 | 2494 | 8 | 61 |
| Burning buildings | 0.396 | 0.9043 | 1.1344 | 1.7374 | 0 | 527 | 8 | 74.2 |
| Collapse | 0.0942 | 0.3392 | 0.7412 | 1.6051 | 0 | 325 | 8 | 71.8 |
| Inactive map | 0.3367 | 0.6063 | 1.0899 | 3.6813 | 0 | 0 | 0 | 71.9 |
| Four regions | 2.0848 | 2.7046 | 3.2695 | 3.5283 | 0 | 5312 | 32 | 72.7 |

Worker round trips at p95 measured 0.1649 ms for an empty request and 0.1860 ms to copy and transfer an inspection. Both include dispatch and acknowledgement. The four-region run is sequential. Collapse measures local support failure and falling sand. The river uses a stepped side-view channel. Rain injects water cells. These are controlled workloads, not complete games.

## Target hardware still to measure

On Ryzen 7 7700X and RX580 8 GB aim for 60 FPS at 1080p with p95 simulation at or below 4 ms. Tick variance and counts above one frame budget are simulation metrics only. Renderer, GPU, AI, navigation and displayed frame pacing require a separate integrated run. Timing varies by runtime and load. Compare repeated runs on the same machine before setting a regression threshold.
