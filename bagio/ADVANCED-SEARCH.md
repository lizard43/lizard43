# BAGIO Advanced Search — Implementation Plan

Release planning: v20261216-0001

## Objective

Enable historical research across the entire Bally Alley archive using one compact search box, preserving static GitHub Pages hosting, existing message identifiers, threads, filters, and archive JSON formats.

## Current implementation

In archive.js, searchableMessage() builds lower-case metadata; filteredMessages() uses includes(query) against that metadata or bodySearchMatches. searchMessageBodies() retrieves body chunks in batches of six through fetchBodyChunk(), caches requests, checks a generation counter, and builds snippets. buildBodySearchSnippet() and searchMatchSnippet() currently operate on one literal query. index.html provides #searchInput, a message-body toggle, settings, and live results. The data directory separates messages.json metadata from bodies/*.json text; keywords.json is a limited browsing vocabulary, not a complete search index.

The motivating query contest|competition|compete|bet|prize currently searches for the literal expression. The historical research use case is to find references to original DNA developers competing to save ROM bytes. The actual historical message has not yet been verified.

## Query contract

| Expression | Meaning |
| --- | --- |
| bytes | Case-insensitive word search |
| save bytes | Implicit AND, anywhere in the same message |
| "save bytes" | Contiguous phrase within a field |
| contest OR competition | Either term |
| bytes AND contest | Both terms |
| bytes -basic | Exclude BASIC |
| NOT basic | Negation |
| (contest OR competition) AND bytes | Grouping |
| compet* | Prefix wildcard |
| from:"Tony Miller" | Sender name/address |
| subject:TERSE | Subject field |
| body:bytes | Body field |
| after:2005 | On or after January 1, 2005 UTC |
| before:2010-01-01 | Strictly before the specified UTC date |
| id:15985 | Exact message number |
| /sav.*bytes/i | Explicit regular expression |

Precedence: parentheses, unary NOT/exclusion, AND (including implicit AND), OR. Recognize Boolean operators case-insensitively; quote operator words to search literally. Provide quoted literals and escapes. Document tokenization of hyphenated names, punctuation and technical terms such as Z80 and $FF; retain literal substring mode for exact legacy behavior. Consider pipe as an OR alias in advanced mode and explicit regex mode for bare regex expressions. Unknown fields, malformed dates, unmatched quotes or parentheses, and invalid regex produce a helpful syntax error, not zero results. Scope phrase/regex evaluation to individual fields; AND can match across fields of one message, never across separate messages in a thread.

## Implementation sequence

1. Query parser: add search-query.js, tokenizer and AST; pure functions, no eval. Implement literals, phrases, Boolean operators, exclusions, grouping, field qualifiers and syntax errors. Test with Node's built-in test runner.
2. Search engine: add search-engine.js; evaluate AST against metadata and body as one message record. Integrate with filteredMessages() and existing sender/topic/person filters; retain body toggle. Explicit body terms when bodies are disabled should show an actionable prompt. Do not report final negative/zero results while required bodies remain unresolved. Preserve message numbers and source links.
3. Wildcards and regex: bounded pattern length and wildcard expansion; avoid constructing unescaped regex from normal search text. Run arbitrary regex only in a dedicated worker with a hard timeout and termination/recreation, since synchronous regex can block a worker. Reject unsupported flags and bound input. Keep literal mode available.
4. Worker: add search-worker.js, request IDs, progress, cancellation and stale-result rejection. Reuse existing chunk manifest/versioning, bounded concurrency and caching; decide worker ownership of chunk fetching after profiling. Report failed chunks and allow retry; distinguish incomplete results from complete zero matches. Debounce typing and preserve last valid results during syntax errors. Provide fallback for worker failure without running unbounded regex on the UI thread.
5. Results: return message IDs, matching field/ranges, score and snippet data. Highlight positive terms only using text nodes, preserve original text/links, show matching child message in thread view, and maintain existing pagination. Add relevance/date sort without changing default browse order. Avoid counting quoted replies as independent historical evidence; optional quote-aware ranking is a later improvement.
6. UI: retain the existing compact toolbar, body toggle and settings. Add accessible search help with examples, mode selection (advanced/literal/regex), clear errors, progress and cancellation, relevance sorting, and mobile keyboard behavior. Update placeholder. Keep Senders, Topics, People and Keywords directory filters working. Serialize query/mode/sort into a backward-compatible URL hash; restore on reload/back/forward and preserve deep links to messages.
7. Performance: benchmark current 23k-scale archive on desktop and Android, cold and warm cache, including network bytes, query latency and memory. First ship worker-backed chunk scan if acceptable; then prototype generated, versioned, sharded inverted index if necessary. Compare custom postings vs MiniSearch using actual corpus. Index metadata and full body, not only 300 keyword terms. Retain authoritative body text for phrase/regex verification and snippets. Locate actual export tooling before choosing integration; no exporter is visible in the current bagio directory. If index is added, generate deterministically with NodeJS, include schema/version/checksum coverage in manifest, and fall back to chunk scan when stale or missing. No server, Python build scripts or GitHub Actions.
8. Qualification and documentation: add tests/search-query.test.mjs and tests/search-engine.test.mjs; run node --test bagio/tests/*.test.mjs from repository root. Add worker/integration/browser regression coverage with suitable local tooling; document launch instructions after verifying current site setup. Record performance measurements and actual historical search results with message IDs, dates, senders and links; do not assume the anecdote exists.

## Acceptance criteria

- Plain, quoted, Boolean, grouped, wildcard, field and regex examples above behave as specified; invalid queries explain errors.
- AND and NOT work correctly across metadata/body, including matches split across fields; no cross-message matches.
- Compare exact result IDs against an independent complete scan of the same archive for representative queries; include DNA contest/byte research, rare terms outside keywords.json, technical punctuation, missing bodies and quoted replies.
- Body toggle, existing directory filters, flat/threaded rendering, pagination, message preview and original Groups.io links remain functional.
- Slow network, missing chunks, rapid typing, cancellation, malformed URLs and hostile/expensive regex do not freeze UI or silently lose results.
- Mobile search field remains usable; keyboard and screen reader status verified.
- Proposed performance targets, subject to baseline measurement: warm typical query under 500 ms on reference desktop, responsive typing on Android, progressive cold-search feedback, bounded memory/network use. Publish measured results rather than claiming targets met without testing.
- No changes to source archive messages; no new runtime backend.

## Delivery boundaries

Planning PR only. Implementation starts after review of query semantics and phases. New files proposed: search-query.js, search-engine.js, search-worker.js, tests/*.test.mjs. Existing archive.js, archive.css and index.html are integration points. Preserve existing sprint and technical debt documents; add a reference to this plan in the sprint document. The current native-software baseline is unrelated to BAGIO search and remains untouched.

## Mobile responsiveness increment — v20261216-0003

Default search debounce 1000 ms, persisted Settings choices 250–1500 ms. Enter executes immediately; clearing restores browse mode immediately. IME composition defers execution. Pending edits retain previous results; obsolete jobs are cancelled by generation and AbortController. Worker owns full metadata/body matching and chunk cache; main thread receives batched IDs, excerpts and progress. Multiple positive terms are highlighted in excerpts. Metadata-only searches also use the worker. Worker failure is reported explicitly. Wildcards, bounded regex, relevance and URL persistence remain pending. Qualification: run Node tests and verify mobile typing, Enter, clear, delay persistence, rapid cancellation, body toggle, missing chunks, threaded and flat results. No browser or deployment qualification claimed.
