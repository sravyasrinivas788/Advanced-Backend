# Advanced Backend Learning Plan
## Project: Scalable Order Processing & Inventory Platform (Node.js + Express)

**Goal**: Move from "2 years experience, comfortable with CRUD APIs" to "understands and has hands-on scars from the concepts that separate mid-level from senior backend engineers" — by building one real, evolving e-commerce system, phase by phase, where each phase exists because the previous one created a real problem.

**Rule for every phase**: Don't move on until you've deliberately *broken* the thing the concept is meant to fix, watched it fail, and then fixed it. Reading about a race condition is not the same as watching two requests oversell your last item in stock.

---

## 0. Prerequisites checklist (before Phase 1)

- [ ] Comfortable with: Express middleware, async/await, Promises, basic SQL
- [ ] Node.js (LTS), Docker Desktop, Postgres client (psql/TablePlus), Redis CLI installed
- [ ] Postman/Insomnia or `curl`/`httpie` for manual testing
- [ ] Git repo initialized, README started

---

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Runtime/Framework | Node.js + Express | Requested stack |
| Primary DB | PostgreSQL (raw `pg` first, Prisma later) | Raw SQL first so transactions/locking aren't hidden |
| Cache | Redis (`ioredis`) | Industry standard, also backs the queue |
| Queue | BullMQ (Redis-backed) | Most idiomatic Node queue; retries/backoff/DLQ built in |
| Validation | `zod` | Type-safe schema validation |
| Auth | `jsonwebtoken` + `bcrypt` | JWT + RBAC |
| Logging | `pino` | Structured JSON logs |
| Metrics | `prom-client` | Prometheus-compatible |
| Tracing | `@opentelemetry/sdk-node` | Distributed tracing |
| Testing | Jest + Supertest | Unit + integration |
| Load testing | `k6` | Scriptable load/chaos tests |
| Containers | Docker + docker-compose | Local multi-service dev |
| Orchestration | Kubernetes (minikube) | Phase 7+ |

---

## Phase 1 (Week 1–2): Core domain & transactional integrity

**Build**
- Models: `User`, `Product`, `Inventory`, `Order`, `OrderItem` (raw SQL migrations, no ORM yet)
- Endpoints: `POST /products`, `GET /products/:id`, `POST /orders` (creates order + decrements inventory), `GET /orders/:id`

**Advanced concepts**
1. **ACID transactions** — wrap order creation + inventory decrement in a single DB transaction (`BEGIN`/`COMMIT`/`ROLLBACK`). Understand atomicity: if inventory decrement fails, order must not exist.
2. **Transaction isolation levels** (`READ COMMITTED` vs `REPEATABLE READ` vs `SERIALIZABLE`) — know what each actually prevents (dirty read, non-repeatable read, phantom read).
3. **Race conditions & row-level locking** — `SELECT ... FOR UPDATE` to lock an inventory row during decrement. Deliberately fire concurrent `POST /orders` for the last unit of stock *without* locking, prove overselling happens, then fix it.
4. **Database indexing** — index `order.user_id`, `product.sku`; run `EXPLAIN ANALYZE` before/after indexing to see the plan change from seq scan to index scan.
5. **Normalization vs denormalization tradeoffs** — decide what to normalize now vs what you'll denormalize later for read performance (set up the debt knowingly).

**Milestone / test**
- A k6 or custom script firing 50 concurrent orders against a product with stock = 1 → exactly 1 succeeds, 49 get a clean "out of stock" error, inventory never goes negative.

**Resources**
- *Designing Data-Intensive Applications*, Ch. 7 (Transactions)
- Postgres docs: `EXPLAIN`, `SELECT FOR UPDATE`, isolation levels

---

## Phase 2 (Week 3–4): Payments & idempotency

**Build**
- Mock third-party payment service (separate small Express app or just a simulated module with random latency/failure) with a webhook callback to your main API
- Order state machine: `PENDING_PAYMENT → PAID → FAILED → FULFILLED → CANCELLED`

**Advanced concepts**
6. **Idempotency keys** — payment webhook can be delivered more than once (that's how real providers like Stripe behave); design the endpoint so replaying the same event is a no-op, not a double-charge/double-fulfillment.
7. **State machines for business processes** — model order status transitions explicitly (a small state-machine table or enum + allowed-transitions map), not scattered `if` flags.
8. **Saga pattern (orchestration-based)** — order → reserve inventory → charge payment → confirm inventory → notify. If payment fails, compensating action releases the reserved inventory. This is your first real distributed-transaction pattern.
9. **Optimistic vs pessimistic concurrency control** — contrast with Phase 1's pessimistic locking; use an optimistic `version` column on `Order` to detect concurrent state-machine conflicts.

**Milestone / test**
- Replay the exact same payment webhook payload 10 times → order ends up in exactly one correct terminal state, inventory count is correct, no duplicate fulfillment events.

**Resources**
- microservices.io — Saga pattern
- Stripe docs on webhook idempotency (read their real-world design even though you're mocking it)

---

## Phase 3 (Week 5–6): Decoupling with queues (event-driven architecture)

**Build**
- Introduce BullMQ. `POST /orders` publishes an `order.created` event and returns immediately. Separate workers: `inventory-worker`, `notification-worker`, `analytics-worker`.

**Advanced concepts**
10. **Event-driven decoupling** — producers don't know/care who consumes; API latency stops depending on slow downstream work (email sending, analytics writes).
11. **At-least-once delivery & idempotent consumers** — a job can be redelivered after a crash; consumers must handle duplicate processing safely (tie back to idempotency from Phase 2).
12. **Dead-letter queues & retry policies** — exponential backoff on job failure, and a DLQ for jobs that exhaust retries, with a way to inspect/replay them.
13. **Backpressure** — what happens when producers outpace consumers; queue depth as a signal, not just logs.

**Milestone / test**
- Kill `notification-worker` mid-load-test → orders still complete correctly; restart the worker → queued notification jobs drain with no loss and no duplicates sent twice to the same customer.

**Resources**
- BullMQ docs (retries, rate limiting, DLQ patterns)
- *Designing Data-Intensive Applications*, Ch. 11 (Stream Processing)

---

## Phase 4 (Week 7–8): Caching & read scaling

**Build**
- Cache product catalog reads in Redis (cache-aside pattern)
- Add a Postgres read replica (docker-compose with streaming replication, or a managed free-tier replica); route order-history/catalog reads to replica, all writes to primary

**Advanced concepts**
14. **Cache-aside pattern** — read: check cache → miss → read DB → populate cache. Write: update DB → invalidate (not update) cache key.
15. **Cache invalidation strategies** — TTL-based vs event-based invalidation (invalidate product cache when price/stock changes via the same event bus from Phase 3).
16. **Thundering herd / cache stampede** — simulate many concurrent requests hitting an expired key at once, all missing cache and hammering DB simultaneously; fix with request coalescing or a short lock.
17. **Database replication & replication lag** — understand *why* a replica can be milliseconds to seconds behind primary.
18. **Read-your-own-writes consistency problem** — a user places an order, immediately views it, and the replica hasn't caught up yet → stale/missing data. Fix with a "read from primary right after your own write" strategy (sticky session or explicit primary read for N seconds).

**Milestone / test**
- Load test: catalog-browsing traffic (high cache hit ratio, report the number) run separately from checkout traffic (always primary). Demonstrate and then fix the read-your-write bug.

**Resources**
- *Designing Data-Intensive Applications*, Ch. 5 (Replication)
- Redis docs: cache patterns, `SETNX` for stampede locks

---

## Phase 5 (Week 9–10): Resilience & security

**Build**
- Rate limiting on checkout + login endpoints (`rate-limiter-flexible` + Redis)
- Circuit breaker around the (mock) payment service call (`opossum`)
- JWT auth + RBAC (customer vs admin roles)
- Input validation everywhere with `zod`

**Advanced concepts**
19. **Rate limiting algorithms** — token bucket vs sliding window vs fixed window; know why fixed-window has burst edge-case bugs.
20. **Circuit breaker pattern** — closed/open/half-open states; stop hammering a failing downstream dependency instead of queuing up timeouts.
21. **Retries with exponential backoff + jitter** — why naive retries amplify outages (retry storms) and how jitter fixes it.
22. **AuthN vs AuthZ** — JWT for authentication, explicit role/permission checks (middleware) for authorization; short-lived access tokens + refresh token rotation.
23. **OWASP Top 10 basics applied** — SQL injection prevention (parameterized queries — you've been doing this since Phase 1, now name *why*), input validation as a security boundary (not just correctness), secrets management (env vars, never in code/git).

**Milestone / test**
- Chaos test: make the mock payment service randomly fail/slow 30% of the time → circuit breaker opens, system degrades gracefully (fast failure + clear error) instead of every request hanging and cascading into a full outage. Verify rate limiter blocks a brute-force login attempt.

**Resources**
- Martin Fowler — Circuit Breaker
- OWASP Top 10 (official site)

---

## Phase 6 (Week 11–12): Observability

**Build**
- Structured logging with `pino` (correlation/request ID on every log line, propagated through the queue into workers)
- Prometheus metrics (`prom-client`): request latency histogram, queue depth gauge, error rate counter
- OpenTelemetry tracing spanning API → queue → worker

**Advanced concepts**
24. **Structured logging & correlation IDs** — a single ID that follows a request from HTTP → queue → worker so you can grep one order's entire journey.
25. **The three pillars: logs vs metrics vs traces** — know when each is the right tool (traces for "why is this one request slow", metrics for "is the system healthy right now", logs for "what exactly happened").
26. **SLIs/SLOs and percentile latency (p50/p95/p99)** — why averages lie and percentiles don't; define an actual SLO for your checkout endpoint.
27. **Distributed tracing across async boundaries** — the hard part most tutorials skip: propagating trace context through a message queue, not just sync HTTP calls.

**Milestone / test**
- One Grafana dashboard showing p50/p95/p99 checkout latency and queue depth over time. One trace that visibly follows a single order from the HTTP request through the queue into the worker completion.

**Resources**
- OpenTelemetry Node.js docs (context propagation section specifically)
- Google SRE Book, Ch. 4 (SLIs/SLOs)

---

## Phase 7 (Week 13–14): Containerize & deploy

**Build**
- Dockerize API + each worker type separately
- docker-compose for full local stack (Postgres, Redis, API, workers)
- Deploy to Kubernetes (minikube) with separate Deployments for API vs workers so they scale independently

**Advanced concepts**
28. **Health vs readiness probes** — the difference (alive vs ready-to-serve-traffic) and why conflating them causes bad rolling deploys.
29. **Horizontal Pod Autoscaling** — scale `inventory-worker` replicas based on queue depth, not CPU.
30. **Rolling deploys without dropping in-flight work** — graceful shutdown handling (finish in-flight jobs before a pod terminates, `SIGTERM` handling in Node).
31. **Service discovery & config** — how pods find Postgres/Redis in-cluster, ConfigMaps/Secrets vs env files.

**Milestone / test**
- Scale worker replicas under a sustained load test and watch queue backlog drain proportionally faster. Trigger a rolling deploy mid-load-test and confirm zero dropped orders.

**Resources**
- Kubernetes docs: probes, HPA, pod lifecycle

---

## Phase 8 (Week 15–16, stretch): Microservices split

**Build**
- Extract `inventory-service` and `notification-service` into separately deployable services, each owning its own database, communicating only via the event bus (no shared DB, no direct service-to-service DB reads)

**Advanced concepts**
32. **Service boundaries & data ownership** — each service owns its data exclusively; others never read its DB directly.
33. **Distributed monolith anti-pattern** — recognize it (services that can't deploy independently because they're too tightly coupled) and avoid it here.
34. **Contract/consumer-driven testing basics** — how services agree on event schemas without a shared codebase breaking silently.

**Milestone / test**
- Deploy and roll back `inventory-service` independently of the main API with zero changes required elsewhere.

---

## Master concept checklist (tick off as you internalize, not just implement)

### Databases & transactions
- [ ] ACID properties
- [ ] Isolation levels (read committed, repeatable read, serializable)
- [ ] Row-level locking / `SELECT FOR UPDATE`
- [ ] Optimistic vs pessimistic concurrency control
- [ ] Indexing & query plans (`EXPLAIN ANALYZE`)
- [ ] Replication & replication lag
- [ ] Read-your-own-writes consistency

### Distributed systems / architecture
- [ ] State machines for business processes
- [ ] Saga pattern (orchestration)
- [ ] Idempotency keys / idempotent consumers
- [ ] Event-driven decoupling
- [ ] At-least-once delivery semantics
- [ ] Dead-letter queues & retry/backoff
- [ ] Backpressure
- [ ] Service boundaries & data ownership
- [ ] Distributed monolith anti-pattern

### Caching
- [ ] Cache-aside pattern
- [ ] Cache invalidation (TTL vs event-based)
- [ ] Cache stampede / thundering herd

### Resilience & security
- [ ] Rate limiting algorithms (token bucket, sliding window)
- [ ] Circuit breaker pattern
- [ ] Exponential backoff + jitter
- [ ] AuthN vs AuthZ, JWT + refresh tokens
- [ ] OWASP basics (injection, validation, secrets)

### Observability
- [ ] Structured logging + correlation IDs
- [ ] Logs vs metrics vs traces
- [ ] SLIs/SLOs, percentile latency
- [ ] Distributed tracing across async boundaries

### Infra
- [ ] Health vs readiness probes
- [ ] Horizontal autoscaling
- [ ] Graceful shutdown / zero-downtime deploys
- [ ] Service discovery & config management

---

## How to use this doc
- Don't start a new phase's "Build" until the previous phase's "Milestone/test" genuinely passes under load, not just manually in Postman.
- Keep a running `LEARNINGS.md` alongside the code: one entry per concept — "what I broke, why it broke, how I fixed it." This is more valuable for interviews than the code itself.
- If a phase feels too easy, you skipped the "deliberately break it first" step — go back and break it.
