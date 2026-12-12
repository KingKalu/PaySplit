<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": true` in the root `turbo.json` or `turbo.jsonc` to opt in; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

### NON-NEGIOTABLES

1. Create a branch for every new feature
2. Before starting any feature, read the root `PRD.md` in full before planning, searching the codebase, or editing code. Treat its scope, functional requirements, acceptance criteria, business rules, and non-functional requirements as the product source of truth. Raise conflicts or ambiguities before implementation rather than silently overriding the PRD.

### Replaceable frontend assets

SVG and image assets used to approximate supplied designs must remain easy to replace. Store them as standalone files under `apps/web/public/assets/` and centralize their paths in a shared asset registry. Do not inline SVG markup, embed base64 images, or couple screen layout to asset implementation details; replacing an asset should not require editing the screen layout.
