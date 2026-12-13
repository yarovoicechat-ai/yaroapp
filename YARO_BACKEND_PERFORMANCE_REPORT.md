# Yaro backend performance report

**Checked:** 13 December 2026 (IST) · **Latest server ref:** `fd2f6d4b14d7b69a33c0cef7c09630fed88273cf`

## Read-only production snapshot and source findings

- `/healthz` and `/livez` returned HTTP 200; `/readyz` returned `READY`. In `YaroServer/src/index.ts:350`, readiness currently hard-codes `db: CONNECTED`; that field does not establish live database readiness.
- `/api/v1/monitoring/health` reported `HEALTHY`, MongoDB connected, RSS 508.96 MB, heap used 162.78 MB and 0 active sessions at the moment queried. `YaroServer/src/controllers/monitoringController.ts:30` returns fixed `apiLatencyMs: 12`; it is not request latency.
- `/metrics` process RSS was 532,869,120 bytes (~508 MB); `YaroServer/ecosystem.config.js:9` restarts at 1 GB. Five workstation health requests took 201–234 ms.
- No host CPU/load average, total RAM/swap, disk I/O, provider network graphs, MongoDB tier/slow-query/index utilization, event-loop delay or peak-time sample was available. No capacity upgrade is supported by this evidence; overload during peak hours is not ruled out.
- The latest server worktree includes local uncommitted edits and was not changed. A client/server feature conflict found in local calculator edits was not merged into the latest app client without reconciling its socket acknowledgement contract.

## Action

No backend optimization or deployment was made without profiling and owner approval. Collect provider graphs and correlated API/database traces during a lag window; expose real `/readyz` database state, measured endpoint latency, event-loop lag and DB pool pressure; run representative concurrent-room load tests; inspect query plans/index usage and Nginx/PM2/container limits. Compare CPU, memory, disk, DB and request latency before considering a VPS upgrade.
