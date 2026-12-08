# INT002A audit and evidence

Read scripts/staging/README.md and docs/INT-002A-STAGING-READINESS.md first.
All scripts are local-only. No hosting SDK, remote Git mutation or deploy command.

- audit.py: cached Git refs, tracked source names, YAML triggers, variable names
  only, preservation. Requires Python/PyYAML already available in this environment.
- validate.py: Node22/pnpm11.13.1, four typechecks, all unit/PG/Node tests,
  builds and two migrations sequentially. Exact exclusive synthetic DB required;
  nonblocking file lock; labels via INT002A_VALIDATION_LABEL, log creation exclusive.
- guard-drill.mjs: read-only probe, migration and configuration refusals, compares
  all public tables and migration journal. Uses exclusive guard DB, not regression.
- build-drill.mjs: actual ERP/POS builds through sanitized staging wrapper.
- history-proof.mjs: restores original preserved NOM003 synthetic dump into NEW
  exclusive history DB, repeats migration and compares all public tables/metadata.
- config-check.py: offline syntax/templates + child HTTP refusals before transport.
- report.py: Spanish report, CSV/JSON matrices, mobile HTML from local evidence.
- html-smoke.mjs: real Chromium, local report HTML only, widths390/820/1280,
  native keyboard details, filter and overflow. Not a staging business journey.

Evidence fixed path /workspace/int-002a-evidence; source /workspace/doravia-audit.
Drills refuse overwriting their logs; a repeated run needs a reviewed distinct
output destination rather than deleting evidence. Runtime setup/env private
synthetic fixtures are not delivered as secrets. No real .env content is read.
Node/source scripts are syntax checked and full commands/results in DELIVERY.
