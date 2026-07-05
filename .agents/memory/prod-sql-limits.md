---
name: Production executeSql limitations
description: What SQL queries work and fail in prod via executeSql tool
---

## Rule
Production `executeSql` is READ-ONLY and returns ROLLBACK for many queries. Only simple scalar SELECTs on individual columns work reliably.

**Broken in prod:** MAX(timestamp), AVG(), COUNT(*) FILTER with timestamps, table joins with aggregates, history_logs GROUP BY.
**Working:** COUNT(*) on single tables, scalar column SELECTs, simple WHERE filters on non-timestamp columns.

**Why:** Production DB has query restrictions; the executeSql tool does not explain these — they silently return ROLLBACK.
