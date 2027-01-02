# Pharma Competitive Excellence Program

Research and implementation governance package, created 2027-01-01.

## Documents

1. [Competitive Intelligence](COMPETITIVE-INTELLIGENCE.md) — Egypt, MENA and global reference landscape; evidence standards and demo protocol.
2. [Competitive Feature Matrix](COMPETITIVE-FEATURE-MATRIX.md) — Pharma source-backed baseline and competitor capability comparison.
3. [Gap Analysis](PHARMA-GAP-ANALYSIS.md) — prioritized product, technical, regulatory and operational gaps.
4. [Product & Engineering Roadmap](PHARMA-ROADMAP.md) — staged delivery plan and measurable exit criteria.
5. [Non-Destructive Protocol](NON-DESTRUCTIVE-PROTOCOL.md) — data protection, compatibility, verification and rollback requirements.
6. [Competitive Acceptance Tests](COMPETITIVE-ACCEPTANCE-TESTS.md) — repeatable test scripts for Pharma and vendor demos.

7. [Isolated Pharmacy Provisioning Architecture](ISOLATED-PHARMACY-PROVISIONING-ARCHITECTURE.md) — dedicated database per pharmacy, control plane, registration, atomic bootstrap, tenant-aware runtime, legacy protection, offline isolation and release gates.

## Baseline

- Repository: `moh222salah/pharma`
- Default branch at assessment: `main`
- Commit: `88640d9f0fb42357da6e9204a403de0789b67252`
- Date: 2027-01-01

## Scope and limitations

This package is documentation and research only. It does not change application code, database schema, production data, environment variables or deployment configuration. Competitor features are classified by evidence quality; vendor marketing claims are not independent verification. Pharma statuses refer to source inspection, not a complete live runtime certification.

## Implementation gate

No roadmap item is considered complete until a linked PR passes the repository's typecheck, production build, relevant Playwright/domain tests, regression suite and documented acceptance evidence. Data-affecting work additionally requires a verified backup and isolated restore rehearsal.
