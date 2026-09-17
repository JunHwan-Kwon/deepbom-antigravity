# DEEPBOM requests

When a user asks DEEPBOM to inspect a model artifact, apply the `deepbom-inspect` skill. Prefer the MCP audit's `json-compact` output with `section: "summary"`; it includes every finding category without the full analysis payload. Use `section: "model_summary"` only when detailed structure is requested. Read these results directly instead of launching shell or Python commands to reformat them. These instructions apply to DEEPBOM artifact inspection, not unrelated development tasks.
