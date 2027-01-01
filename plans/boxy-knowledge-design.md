# `knowledge:` in Agent.yml: design note (not implemented)

Status: a design to review. Nothing here is built. The contract for this change asks for the note only, so that the shape can be agreed before code.

## The need

Boxy, and any agent, should answer from a person's own folders (notes, manuals, exports) without the person writing BoxLang. Today that takes a hand-written `Agent.bx`, `aiDocuments( ... ).toMemory( ... )` and a vector memory. A settings key lets the desktop panel and `bxAgents settings` offer it.

## The key

```yaml
knowledge:
  folders:                       # required; one or more, absolute or relative to the project
    - ~/Documents/manuals
    - docs/
  types: [ md, txt, pdf ]         # optional; file extensions to read. Default: md, txt, pdf
  recursive: true                 # optional; default true
  embeddings: embed               # optional; the name of a profile (see models.md#profiles) that can embed. Default: the default profile
  store: box                      # optional; the bx-ai vector memory type. Default: box (in process). Others: chroma, postgres, qdrant ... as bx-ai supports
  chunkSize: 800                  # optional; characters per chunk. Default 800, 100 to 8000
  overlap: 100                    # optional; default 100, less than chunkSize
  topK: 4                         # optional; passages handed to the model per question. Default 4, 1 to 20
```

`knowledge:` absent means no change for anyone. A layer can set any of it with `bxAgents settings set knowledge.topK 6`, because it is plain data; `folders` follows the usual `folders+` marker rules. Settings that name a host path belong in a person's file, not a project's, because the path is the person's; `SettingsChecks` should warn when a project file holds an absolute path.

## What bx-ai gives us (read from the bundled 3.9.0 source, not run)

- `aiDocuments( source, config )` returns a fluent loader. For a folder it is `DirectoryLoader`, with config `recursive`, `extensions`, `excludePatterns`, `includeHidden`, `encoding`. It maps extensions to loaders: txt, md, csv, json, xml, rss, log, pdf.
- `.toMemory( memory, options )` loads, chunks and seeds a memory. Options (defaults): `chunkSize` 0, `overlap` 0, `strategy` recursive, `dedupe` false, `dedupeThreshold` 0.95, `trackTokens`, `trackCost`, `async`, `batchSize` 100, `continueOnError` true. It returns a report: `documentsIn`, `chunksOut`, `stored`, `skipped`, `deduped`, `tokenCount`, `embeddingCalls`, `estimatedCost`, `errors`, `duration`.
- Vector memories (`BoxVectorMemory`, Chroma, Postgres, Qdrant and others) take `embeddingProvider`, `embeddingModel` and `embeddingOptions` in their config, and answer `getRelevant( query, limit )`.
- Unverified: whether the agent reads a vector memory for retrieval on its own, or only through a tool. The design below does not depend on it.

## How it would be wired

1. **Build** (`ProjectValidator`, new `KnowledgeSettings` like `AiSettings`): check the folders exist or are creatable, the types are known, `embeddings` names a profile, `chunkSize`, `overlap`, `topK` are in range. Errors in the same style as the other sections. `bxAgents inspect` gets a `knowledge` section (folders, file counts, last index time) in the documented JSON.
2. **Index** (`bxAgents knowledge index`, a new verb with `--json`, and `settings`-style exit codes): runs `aiDocuments( folder, ... ).toMemory( store, { chunkSize, overlap, dedupe: true } )` per folder. The store key is the agent name so it is found again. It is incremental: a manifest in the agent's data home (`knowledge/index.json`: path, size, modified time, chunk ids) skips unchanged files and drops chunks of deleted ones. `knowledge status` prints the report.
3. **Use at run time**: one tool, `searchKnowledge( query )`, attached by the generator when `knowledge:` is set. It calls `getRelevant( query, topK )` and returns passages with their file path and chunk number, so the answer can cite. A tool, not silent prompt stuffing, so the model decides when to look and the guard and approval middleware see the call like any other.
4. **Where the index lives**: in the agent's data home (`~/.bxagents/<agent>/knowledge/`) so `data backup` and `restore` carry it. The `box` store is rebuilt from the manifest at start when it is in process.

## Security

- Folders are read-only. The indexer never writes to them, follows no symlink out of a folder, and skips hidden files unless asked.
- The tool returns only passages from the listed folders; the path it reports is relative to the folder.
- Retrieved text is untrusted input: it can hold instructions. `inputSanitizer` and `scanToolResults: true` should be on whenever `knowledge:` is, and the build warns if they are not.
- Embedding sends file text to the embeddings provider. With a hosted provider that means the person's documents leave the machine. The build prints that once, and `embeddings` pointing at a local `openai-compatible` `baseURL` keeps it local.
- No secrets in `knowledge:`. A provider key comes from its profile's `apiKeyEnv`, as everywhere.

## Open questions

- Which stores to allow on day one. Proposal: `box` only, then others when someone needs a server.
- PDFs: `PDFLoader` needs a library; check it is in the bundled bx-ai before listing `pdf` in the default.
- Reindex trigger: on `knowledge index` only, or also when the agent starts and a folder changed. Proposal: only on the command, plus a `knowledge.watch: true` later.
- Cost: `trackCost` gives an estimate; the first index of a large folder should ask before running (`--yes` to skip), like `deploy`.
- Whether `topK` should be per question in the tool arguments (a model may want more). Proposal: a fixed setting, capped.

## Tests to write with the code

`KnowledgeSettingsSpec` (each rule), an index spec with a temp folder and the mock embeddings provider (counts, incremental skip, deletion), a `searchKnowledge` spec (passages, citations, `topK` cap), the layered `settings set knowledge.folders+` case, and a security spec (symlink out of a folder, hidden file).
