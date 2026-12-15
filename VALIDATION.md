# Validation

Plugin version: 1.0.2. Pinned engine: DEEPBOM 2.9.0.

Automated MCP integration checks exercise a fresh process, all eleven current tool declarations, capability metadata, selected summary output, finding counts, detailed operation tables, paired-weight receipts and explicit policy decisions, independent SHA-256 checks, a hash mismatch, and a path outside the workspace.

The automated MCP child uses a clock set to 2100 and checks actual TFLite inspection, alongside ONNX and SafeTensors. These are protocol checks; the historical host conversation below has not been repeated for 1.0.2.

## Historical host check — plugin 1.0.0

Antigravity CLI host: 1.2.5 on Linux with Node.js 24.12.0 and Gemini 3.8 Flash (High), tested on 2026-09-17. The self-contained plugin installed successfully and all four MCP tools appeared in the host. The host loaded the `deepbom-inspect` skill and completed a real conversation using one `deepbom_audit` call with `output_format: "json-compact"` and `section: "summary"`. One MCP approval was granted for that call only; no permission settings were changed.

The recorded conversation made three file reads, one file-name lookup, one directory listing, one MCP audit, and **zero shell/Python calls**. The audit returned a 6,776-byte result. It preserved the full SHA-256 and all three cautions and two evidence gaps. The release engine did not report the dirty-development-analyzer provenance gap observed in the earlier local-source setup. These are results from one test, not a guarantee of future model behavior or approval counts.

The installer was also exercised on the packaged directory and its installed configuration was checked against the selected model directory. Antigravity CLI 1.2.5 expands `${PLUGIN_ROOT}` in MCP definitions but did not expand `${workspacePath}` in this test. The installer therefore writes an explicit canonical model directory and Node executable instead of relying on workspace-variable expansion.

Windows and macOS host validation has not been performed. Public validation metadata is in `test/host-verification.json`; raw conversations, account identifiers, authentication data, and local logs are excluded from the repository and release.

Fixture `sample_cnn_float.onnx` is a synthetic DEEPBOM example, not a production model. Its SHA-256 is `d27f25c595159be5d0653412e57c699b2a2e6d91aa89fdd01a207864576ebad0`.
