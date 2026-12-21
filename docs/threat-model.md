# Threat model

## Scope

This threat model covers npm request parsing, registry and OSV evidence retrieval, deterministic policy evaluation and validation, exact expiring approvals, the bounded public-metadata cache, direct dependency inventory, Git diff analysis, GitHub pull-request reporting, agent instruction templates, native pre-tool compatibility candidates and read-only integration preflights, release-package verification, and npm staging.

## Assets

- developer workstation and repository integrity;
- source code and repository metadata;
- environment variables and package-registry credentials;
- the integrity and availability of AgentHawk reports;
- the distinction between direct evidence and unverified metadata.
- release artifact integrity and the npm publishing identity.
- host permission and sandbox authority that AgentHawk must not silently grant or replace.

## Trust boundaries

Package specifications, registry URLs, registry responses, redirects, HTTP status codes, metadata strings, and repository configuration are untrusted. The npm registry is an evidence source, not a trust authority. AgentHawk's normalized internal model is trusted only after schema validation.

Policy configuration is also untrusted input. Strict schemas reject unknown nested fields, numeric thresholds must be non-negative, and the known-malicious action cannot be weakened below `block`.

The Codex hook request path treats the complete payload, declared working directory, raw shell command text, host configuration, hook environment, and vendor failure behavior as untrusted. Only a release-pinned, bounded `PreToolUse` `Bash` shape reaches the transient action contract. Project deployment trust is recorded only after invocation-time verification of the exact current root-bound hook/receipt/runtime pair and no foreign lock; a project hook remains repository-controlled code, not an administrator boundary. Exact local Windows CLI and app-server real-host harnesses pass, and [ADR 0013](adr/0013-codex-project-hook-ownership.md) accepts an exclusive project-hook ownership design. The local ordinary CLI matrix additionally proves unrelated zero-provider behavior, allow execution, visible warn denial, distinct review/block/error denial, malformed emergency denial, exact tool-set binding, removal, and controlled performance. The pinned hosted Windows environment rejects the restricted-token split writable-root projection before execution; its gate pins the normalized output digest and exact tagged-source reason, requires true marker absence, observes zero provider traffic, and verifies removal. [ADR 0014](adr/0014-codex-support-scope.md) therefore keeps the row unsupported. Exact tagged source also shows Code Mode's execute handler does not expose a pre-tool payload. Future vendor edges remain untrusted independent boundaries. [ADR 0012](adr/0012-native-hook-enforcement-boundary.md) defines the complete native gate.

The Claude Code fixture adapter is a separate untrusted edge. Canonical `Bash` and
`PowerShell` payloads, settings sources, shell grammars, host modes, and failure
semantics cannot inherit Codex evidence. Interactive settings hooks wait for
current-folder trust or previously accepted parent trust that extends to the
folder; `-p`/SDK has no trust dialog. Hooks execute with the user's authority and
inherited environment. Bare mode, settings-source selection, managed-only policy,
or hook disabling can exclude them. [ADR 0015](adr/0015-claude-code-hook-edge.md)
pins the research candidate, validates the closed process boundary, and keeps every Claude row unsupported. [ADR 0016](adr/0016-claude-project-hook-ownership.md) adds only a two-snapshot, minimum-disclosure project-settings preflight. It does not mutate settings, prove activation, or establish ownership/readiness.

## Abuse cases and mitigations

| Threat | Mitigation | Residual risk |
|---|---|---|
| Spec smuggles a URL, Git ref, alias, or local path | Parse/classify before provider access | npm grammar evolves; unsupported valid forms may require review |
| Control characters or whitespace alter logs/requests | Reject them during parsing | Unicode confusables require later policy handling |
| Registry URL leaks embedded credentials | Reject username/password components | External proxy configuration is outside this boundary |
| Redirect escapes to an unsafe protocol | Manual bounded redirects; validate every target | HTTPS endpoint itself may be malicious |
| Provider hangs or streams indefinitely | Abort timeout and byte-counted stream reads | Network resource use exists within the configured bounds |
| Provider returns huge, malformed, or non-JSON data | Content-length and streaming limits, UTF-8 and JSON validation | Runtime/parser vulnerabilities remain possible |
| Provider error becomes implicit success | PG013 review; strict mode adds a typed evaluation error and makes the finding non-approvable | Provider availability can still interrupt evaluation |
| Invalid or impossible provider timestamps influence age rules | Strict calendar validation at provider and policy boundaries | A valid timestamp remains registry-supplied evidence, not independent proof |
| Hostile body or exception leaks secrets | Fixed diagnostic messages; never include bodies, URLs, headers, or caught details | Host-level logs outside AgentHawk are not controlled |
| Lifecycle script executes during inspection | Read script names only; never install or execute | Malicious code without lifecycle scripts is not detected |
| Metadata claims a false repository, integrity value, or provenance advertisement | Treat it as registry evidence, not proof of benignness; do not label attestation presence as verified provenance | Metadata-only cryptographic binding and artifact-byte verification remain deferred under [ADR 0008](adr/0008-provenance-verification-boundary.md) |
| Strong finding is hidden by a weaker finding | Fixed error > block > review > warn > allow precedence | Policy actions can intentionally suppress approvable rules |
| Similar-looking name is treated as proof | Label PG005 as a heuristic and require review | Conservative matching can still produce false positives or miss confusables |
| Policy YAML exhausts memory or expands aliases | Require a regular file, enforce a 256 KiB bound, reject duplicate keys and aliases | Local filesystem races remain possible within the bounded read |
| Standalone validation exposes policy contents, local paths, or provider data | Return only normalized version/mode and a deterministic digest; use fixed redacted errors; perform no provider/cache operation | The digest intentionally reveals when two normalized policies are equivalent |
| Provider diagnostics leak through reports or digests | Fixed rendered messages and normalized failure digest inputs | Timing and provider status remain observable by design |
| Hostile text injects terminal controls | Escape C0/C1 control characters before terminal output | Terminal behavior outside standard control ranges is platform-dependent |
| OSV POST is redirected or oversized | Bound request bodies; reject POST redirects; reuse HTTPS/credential/timeout limits | The OSV endpoint itself may return hostile JSON within the body limit |
| A partial OSV page is treated as complete | Follow `next_page_token`; truncated pagination is PG013 | OSV may still omit records that exist outside the query window |
| Abbreviated batch matches are used as findings | Hydrate `/v1/vulns/{id}` and validate before PG010/PG011 | Hydration failure fail-closes the evaluation |
| CVSS vectors are converted into guessed ratings | Use documented qualitative labels only; unknown severity does not match PG011 | Advisories that publish only vectors are not severity-matched |
| Disabling OSV is confused with provider failure | Explicit `registries.osv.enabled: false` is digest-visible status `disabled` | Operators can disable a required evidence source |
| Broad, stale, or forged approval weakens policy | Strict exact coordinates, required reason/times, maximum validity, and preserved findings | Repository writers can still authorize approvable review findings |
| Approval verification leaks exception contents or overstates applicability | Return only bounded aggregate time states and a semantic digest; apply nothing; keep policy-owned maximum validity at enforcement time | Counts and digest reveal file equivalence and lifecycle state by design |
| Local diagnostics expose secrets, execute tools, or overstate readiness | Fixed paths and enums, production configuration readers, exclusive cleaned cache probe, bounded sanitized `git --version`, no package-manager/provider invocation, and no raw paths/content/errors | A successful probe is point-in-time capability evidence; local Git and the operating system remain trusted boundaries |
| Initialization overwrites maintainer instructions, escapes the repository, or exposes partial content | Fixed contained targets, compiled bounded assets, exact-byte preflight, case and link checks, exclusive lock, complete staged files, no-replace hard-link publication, identity and bounded exact-content cleanup fences, and non-recursive rollback; changed or unknown bytes are preserved | Portable APIs cannot guarantee a multi-file transaction or defeat a same-user filesystem race; crashes can require documented fixed-target recovery |
| A policy or approval path redirects through a symlink/junction or mutates during read | Reject observed symbolic path components; compare opened identity and pre/post size and identity; use one bounded read | Portable component checks are not atomic against a local actor able to race filesystem changes |
| Cache poisoning, traversal, oversized data, or stale evidence creates false confidence | Provider-aware hashed keys, strict bounded schema, regular-file and timestamp checks, credential stripping, provider payload validation, live-only online admission, and mandatory PG013 for offline cache use | A local-account attacker can forge provisional findings or deny service, but cannot obtain a clean cached admission |
| Hostile Git ref, environment, or repository config redirects analysis or causes execution | Resolve refs with `--end-of-options`; sanitize inherited `GIT_*` variables; use direct argument arrays, immutable commit IDs, fatal UTF-8, disabled external diff/text conversion, bounded execution, and no shell | The trusted local Git executable and operating system remain in the boundary |
| Manifest changes without regenerated resolution data | PG014 correlates direct dependency changes with a recognized lockfile diff from the same base | A changed lockfile is not proof that its contents correctly resolve the manifest |
| Approval overrides a hard security result | Resolve only approvable review findings; never resolve blocks, errors, or non-approvable reviews | Incorrect `approvable` classification in a future rule remains a code-review risk |
| Pull-request content gains privileged workflow authority | Evaluate in an unprivileged `pull_request` workflow; isolate the opt-in commenter in a non-executing `workflow_run`; validate, label, escape, and bound artifacts before rendering | A diagnostic comment is not authoritative and GitHub remains in the trust boundary |
| Hostile report text breaks Markdown or terminal rendering | Escape Markdown structure, HTML, links, C0/C1 controls, DEL, and bidirectional controls; cap rendered summaries and comment searches | New rendering contexts require separate escaping review |
| Agent instruction text is mistaken for enforcement | Templates state that they are advisory, fail closed on unknown outcomes, preserve host permissions, and require protected CI | A compromised or disobedient agent can ignore prompt-level instructions |
| Release tarball omits runtime code, changes dependency linkage, or includes sensitive/development files | Exact canonical dry-run and tar manifests, tar-header validation, non-symlink intermediate directories, regular non-symlink final files, size bounds, metadata locks, packed dependency validation, and entrypoint smoke tests | A reviewed allowlist can still intentionally include vulnerable code |
| Untrusted build code steals a publishing identity | Keep the build/test job credential-free; grant OIDC only to a protected job that performs no checkout, project install, project script, or package-code execution | Pinned GitHub and npm tooling remain supply-chain trust dependencies |
| A substituted or cross-run artifact is staged | Same-run artifact name binds the full commit SHA; require an exact five-file set, SHA-256 checks, strict release manifest, exact version/source identity, and an integrity-pinned npm CLI | GitHub artifact storage and runner integrity remain external dependencies |
| CI directly makes a dual-use package public | Restrict the npm trusted publisher to `npm stage publish`; require protected-environment review and separate npm 2FA promotion; store no npm token | An authorized maintainer can still approve a harmful or mistaken staged release |
| Bootstrap credentials or artifacts are misused | Permit one interactive 2FA bootstrap only for exact manually dispatched CI artifacts, core before CLI; prohibit automation tokens, rebuilds, and silent procedure changes | The first version lacks OIDC provenance and the maintainer workstation is temporarily trusted |
| Provenance is overstated | Describe provenance only as source/build linkage and explicitly record the bootstrap version's absence of attestation | Trusted publishing does not prove code is benign; npm and GitHub remain external trust dependencies |

## Native-hook threats and implementation gates

The development-only [Claude Messages fixture](adr/0018-claude-host-fixture.md)
models a bounded two-turn API exchange on numeric loopback. It emits one closed
echo or marker-helper command, forwards nothing, and launches no process. Its phase and
client-result enums are not evidence of hook activation or command execution.
Real-host testing still requires separately verified artifact, environment,
network, settings, and independent execution/non-execution marker boundaries.
Raw fixture requests and synthetic capability bytes are not logged or reported.

[ADR 0019](adr/0019-claude-host-isolation.md) adds a pure Linux container launch
and inspection contract and conditional evidence reducer. Exact environment
checks precede the `env -i` entrypoint to reject loader-variable execution;
healthchecks, restart and daemon logging are disabled. The closed profile rejects
host mounts/namespaces, added capabilities, published ports, devices and resource
limit drift. A later trusted launcher must independently inspect the never-started
container and exact image, then collect separate filesystem marker, emergency
denial, lifecycle and confirmed cleanup evidence. Supplied JSON or a valid argument
vector is not isolation proof. The daemon, kernel and prepared image remain
trusted; no actual-host execution or native support is established by this slice.

[ADR 0020](adr/0020-claude-artifact-preparation.md)'s development-only artifact
preparation pins the Linux executable, public key, detached signature, and entire
manifest before acquisition. Fixed official TLS requests disclose no repository,
prompt, credential, or environment input. A fresh GPG home, explicit keyring,
closed machine-status grammar, bounded child output, and confirmed closure prevent
ambient key/configuration trust or diagnostic leakage. The binary request follows
successful metadata authentication; streamed and independently reread hashes must
match before a non-execution receipt is returned. Files remain non-executable.

Exclusive creation, private POSIX modes, regular single-link files, canonical
owned parents, and identity fences reject observed collisions and drift. Per-I/O
deadlines stop admission but do not cancel kernel calls. Late writes can alter
retained state; handles close only after their own I/O settles, and unconfirmed
closure is a failure under an externally bounded hosted job. Nothing is deleted
automatically. A retained or partial receipt is not launch authority. Same-account
and privileged races, system TLS roots/GPG, signing-key compromise, and separately
distributed revocations remain assumptions or residual risks. Artifact authenticity
is not benignness, runtime isolation, hook activation, or a native support claim.

Before portable runtime assembly, [ADR 0021](adr/0021-runtime-archive-preflight.md)
adds a development-only fixed dependency archive preflight: policy-owned SHA-512
pins precede bounded decompression and closed regular-file tar inspection. Links,
traversal, case/prefix collisions, expansion and dependency-closure drift are
rejected. License files remain package data, not a compliance conclusion. Neither
an inventory nor matching archive bytes establishes portability, provenance,
benignness, activation or launch authority; later assembly must verify bytes anew.
The preflight creates no files and executes no package code.

[ADR 0022](adr/0022-fixture-runtime-assembly.md) builds only reviewed AgentHawk
source in a trusted development checkout, then assembles six verified package
snapshots as regular files without execute permission. An interpreter could still
load those bytes; file mode is not an execution sandbox. Clean Git output alone is insufficient:
the command hashes bounded regular tracked files against their index blobs,
rejects ignored/untracked own source inputs and pre-existing `dist`, and fences
source/index identity before and after fixed compiler and lifecycle-disabled pack
commands. Linux process-group quiescence is required, not merely parent closure.
The compiler, package manager, installed build dependencies and builder remain
trusted. This is observed fresh-build binding, not reproducibility or provenance.

All six archives are verified before the runtime destination is created. Opaque
in-process capabilities carry copied verified bytes, not authority from a caller's
inventory or release receipt. Fixed npm transport discards bounded response cookies
without persisting or sending them. Compressed pins, framing and full archive policy
still apply. The contained writer tracks every intermediate directory, uses
exclusive private regular single-link files, reopens/hashes stored bytes, and
enumerates expected children with bounded directory handles. File and directory
handles share late-completion and closure accounting. Unknown network/process/file
closure remains `closure_unconfirmed`, including during cancellation.

Build scratch, `dist` and partial runtime state are retained, never automatically
deleted or adopted. Same-account/privileged races and hostile kernel or network
filesystems remain outside the guarantee. Stored source identifiers remain a
caller observation; only the completed production orchestration reports observed
fresh-build binding after its final source fence. Neither the record nor the brand
authorizes later execution. `executed: false` refers to the assembled runtime and
vendor software; trusted Git/compiler/pack tools do run during development preparation.
Portability, image isolation, host activation and native support remain unproven.

[ADR 0023](adr/0023-runtime-relocation.md) adds non-executing relocation evidence.
Only a successful preparation result, branded after final source verification and
confirmed handle settlement, yields its current plan. Actual source files and the
expected assembly record are independently reread through bounded regular-file
and directory checks. The record is data, not authority. A separate private
snapshot contains copied actual reread bytes; the writer requires that snapshot's
exact plan and checks its inventory again before exclusive destination creation.
Final source/destination rereads require unchanged identities and hashes within
each tree, matching planned digests and disjoint file identities between trees.
No filesystem copy, installed-store links, overwrite or automatic cleanup is used.
Unconfirmed closure remains a hard failure, and partial state is retained.

This is point-in-time byte equality, not atomic immunity to a same-account writer,
publisher authentication, permission to launch, or portability proof. Node 24's
permission model is a trusted-code guardrail, not malicious-code isolation; it
does not establish the required OS-level checkout/store exclusion. Execution
smokes therefore follow the separately verified contained-image boundary.

[ADR 0024](adr/0024-image-base-metadata-preflight.md) adds only fixed base-image
metadata preflight. Two detached bounded byte snapshots must match compiled raw
size/hash pins before decoding. Exact-wire pins exclude alternate configuration,
embedded download URLs, platform/media drift, build triggers and parser ambiguity.
The linked manifest/configuration fixtures are independently checked for their
closed profile. Private success state holds only copied metadata; cloned public
summaries cannot recover it and no caller pin can expand acceptance.

Layer descriptors, compressed-size totals and uncompressed diff IDs remain
declarations, not verified image bytes. Initial registry/TLS/pin selection is a
trust assumption, not signature verification, benignness or a vulnerability scan.
The Node base's environment and entrypoint are not accepted as the final launch
profile. A later builder must inspect inputs before any inherited ONBUILD trigger
could run and close every acquisition/context path; checking the resulting image
alone is too late. Current Docker absent/null inspection differences remain
fail-closed compatibility gaps pending separately reviewed daemon observations.
No image creation, Docker call, layer acquisition, runtime or vendor execution,
isolation, activation or native support follows from metadata verification.

[ADR 0025](adr/0025-image-layer-verification.md) specifies the compressed-byte
acquisition boundary. Only the exact private metadata result yields the fixed
ordered layer descriptors. The separate Docker transport cannot broaden existing
Claude/npm transport policy. Anonymous tokens are read from one fixed pull-only
auth endpoint and sent only to the registry, never its one allowed digest-bound
CloudFront redirect. No account credentials, cookie jar, proxy environment,
challenge-selected realm, range/resume, retries or alternate CDN are admitted.
Tokens, signed URLs and raw failures are neither logged nor stored.

Explicit raw-header/framing, chunk, request, elapsed-time and total-byte limits
bound acquisition. Streamed counts/hashes and independent stored-file rereads
must both match, with complete flat-directory inventory, exclusive private regular
single-link files, safe canonical ancestors and pre/open/post identity fences.
Tracked I/O settlement preserves first-cause cancellation and gives unconfirmed
closure precedence over ordinary failure. Partial state is retained without
automatic deletion. Synthetic test-world results cannot recover production-private
observations; public receipts and copied summaries are not authority.

ADR 0026 adds bounded decoding after each final compressed pin match and file
close. The decoder receives a private copy. It rejects malformed framing,
extra members, trailer mismatches, excess expansion and out-of-order diff IDs.
Each stream is limited to 1 GiB with a shared 2 GiB ceiling. Unconfirmed decoder
closure fails the operation. The native decoder remains a trusted dependency.

The result is point-in-time evidence. Same-account or privileged writers and
hostile filesystems can change stored bytes. Future construction must revalidate
actual files independently. Hash equality does not
authenticate a publisher, verify tar semantics, establish
current vulnerability status, prepare an image, or permit execution. Registry/CDN
availability, anonymous rate limits, TLS/DNS and host trust remain external risks.
Actual fixed-layer hosted verification passed before and after PR #66's merge;
no native-support row changes because byte verification passes.

[ADR 0026](adr/0026-image-construction-boundary.md) limits the first archive step to
four bounded JSON strings generated from private pinned inputs. Rebuilding
the configuration excludes inherited startup settings. Even an exact copy
of these strings conveys no storage, layer verification or launch authority.

Archive construction retains the measured compressed copies privately through
writing. It never accepts caller paths for members or interprets inner tar data.
The independent reader rejects links, alternate headers, changed metadata,
missing or reordered blobs, nonzero padding, truncation and trailing data by
checking the exact profile against fresh inputs. It ignores stored lengths for
allocation and reads. Exclusive creation, sync, reopen, inventory checks and
closure settlement reduce substitution risk. A hostile same-account writer
could still replace a file after observation. Partial archives stay on the
disposable runner until teardown. No archive or receipt grants launch authority.

Daemon loading interprets/extracts image
content and is not equivalent to storing pinned compressed bytes. Current
published runner inventories and upstream archive advisories leave the intended
daemon baseline unreviewed. No exploit in these blobs or exact affected-version
mapping for the old daemon is asserted. A maintainer decision is required before
privileged patched-daemon setup in disposable CI; workstation changes and weaker
containment remain excluded. A directly serialized closed base image would avoid
Dockerfile triggers and inherited defaults, but still needs independent byte,
daemon-completion and inspection evidence. Public receipts, client termination,
HTTP success or an image's existence cannot substitute for those measurements.

The Claude lifecycle candidate implements ADR 0017 receipt-first install and
settings-first remove. Four exact paths must be ignored/untracked before any
artifact and under its owned lock. Real-filesystem no-replace probes, repeated
ownership checks, exact-byte deletion fences, and non-recursive cleanup protect
against observed collisions. Partial publication or unprovable cleanup reports
recovery rather than success; retained staging keeps its lock. This does not
eliminate same-user TOCTOU races or prove host activation. CLI process termination
can retain crash state; internal API cancellation is tested separately.

The Codex rows describe an implemented but unsupported compatibility candidate plus exact exclusion evidence. Other vendor rows remain design requirements. Installation, recovery, manual activation, and a reproducible named real-host gate must all pass for every separately claimed surface.

| Threat | Required implementation gate | Residual risk |
|---|---|---|
| Vendor hook payload bypasses the policy engine or smuggles hostile fields | The Codex edge uses a release-pinned closed schema, strict bounded JSON framing, and a versioned internal action; raw vendor objects never enter policy | Vendor schemas and tool coverage can change between versions; later adapters require independent edges |
| Hook `cwd`, policy, approvals, and manifest resolve from different roots | The Codex edge passes only the validated absolute `cwd`; the authority loader requires it to equal the discovered canonical Git root, uses only co-rooted defaults, rechecks optional absence and root identity, and rejects nested/workspace-targeted actions | PATH-selected local Git, filesystem-specific identity quality, unsupported path aliases, and same-account races remain in the boundary |
| Ambiguous or unauthenticated-dialect shell text is treated as a safely analyzed dependency add | Record Codex input as restricted `portable`, not an inferred shell; reject percent, caret, exclamation, wrappers, composition, ephemeral execution, and unsupported install-like forms; evaluate only the fixture-backed direct npm/pnpm add grammar | Unknown target-shell constructs, scripts, child processes, manual terminals, remote environments, or unhooked tools can still conceal dependency operations |
| AgentHawk's allow bypasses host permissions or a warning disappears | Serialize allow as neutral; use a tested visible neutral warning channel or deny warn for review; never emit vendor auto-allow or rewritten input | The host may independently allow the command under its own policy |
| Hook failure, serializer failure, or timeout becomes an advertised fail-closed control | The Codex edge creates the shared eight-second deadline before input, disposes it after output, uses bounded framing and normal serialization, and has an independent constant non-empty exit-2 denial. The harness settles started work. Later edges require equivalent proof; document vendor timeout behavior and require Cursor `failClosed: true` | Filesystem cancellation is best effort, remote provider computation and universal process-tree termination are not guaranteed, and a process that cannot start, a host timeout, or a bypassed hook can still proceed; protected CI remains final |
| Hook input or diagnostics disclose commands, prompts, paths, transcripts, or credentials | Read only bounded event/tool/command/cwd fields; keep raw commands transient; use fixed redacted reason codes; exclude sensitive fields from reports, digests, stdout, and stderr | The host itself supplies the hook environment and can log outside AgentHawk |
| Repository or user hook is described as tamper-proof policy | Record `project`, `user`, `managed`, or `unknown` as a non-authoritative deployment declaration and state each tier's limits | A user or repository writer can disable mutable hooks; managed deployment still depends on host and binary integrity |
| Setup overwrites a foreign hook, trusts itself, or removal deletes changed configuration | Use only fixed project targets, a strict paired receipt, exclusive no-replace publication, receipt-first install, hook-first removal, identity fences, bounded redacted states, and no merge/adopt/force/trust write; prove interruption recovery before support | A same-account or repository writer can still mutate the hook, receipt, runtime, package, or Codex settings after a check |
| A copied or replayed receipt is treated as ownership in another repository | Bind the generated hook and strict path-redacted receipt to one 256-bit installation identifier plus the canonical root and exact bigint identity through a fixed length-framed digest; verify the pair again at invocation before declaring project trust | The binding is not a secret or authentication against a same-account writer; repository moves intentionally require recovery |
| Status follows a linked/aliased/changed target, leaks private state, or confuses artifact readiness with host activation | Observe only fixed contained targets twice; reject links, hard links, unexpected types, aliases, oversize content, identity/size changes, malformed closed records, and root-binding/hook/settings/digest mismatch; derive at most one staging target from a canonical lock; emit only bounded ownership/readiness/aggregate-ignore/blocker enums and keep activation explicitly unproven | Portable Node APIs cannot atomically exclude every parent race, Windows reparse type, bind mount, or hostile/network filesystem behavior; a local writer can mutate state after the snapshot |
| A linked worktree receives a hook file that the pinned Codex host does not load | Detect and reject linked worktrees before mutation; Codex 0.149 redirects project hooks to the root checkout while AgentHawk treats the worktree as an independent authority | Future Codex behavior can change; coordinated root-checkout installation needs a separate ownership decision |
| A vendor without neutral output forces AgentHawk to auto-allow, or a cloud surface hides warnings/provider failure | Keep Cursor unsupported until a real fail-closed harness proves neutral no-auto-approve output; treat Copilot cloud npm/OSV reachability as unavailable until administrator-enabled and tested; deny warnings without a visible neutral channel | Vendor contracts, enterprise firewall policy, and cloud UX can change independently |
| Claude settings run under inherited trust or dialog-free programmatic mode | Treat project hook configuration and every payload/environment value as hostile; [ADR 0016](adr/0016-claude-project-hook-ownership.md) permits only fixed-target repository status and requires activation `unproven`; prove current-folder and inherited parent trust separately from dialog-free `-p`/SDK before any support claim | A repository writer can replace the hook or settings, and a hook executes with the user's operating-system authority |
| Machine-local Claude settings, receipt, or crash-recovery artifacts are accidentally published | Before mutation and again under the operation lock, require quiet shell-free Git ignore and untracked proof for the exact local-settings, receipt, lock, and operation-ID staging targets; block removal too until failed ignore/tracking proof is restored; retain no exclude pattern, source path, or Git output; never edit ignore sources | Git may consult user-global exclude configuration; a user can force-add an ignored file, or exclude configuration can change after the point-in-time check |
| A Claude lifecycle overwrites foreign settings or loses ownership state during interruption | [ADR 0017](adr/0017-claude-project-hook-transaction.md) forbids merge/adoption, requires a strict root-bound receipt, actual-filesystem no-replace capability proof, receipt-first publication, settings-first removal, exact-byte deletion, and explicit post-linearization recovery states | Portable Node filesystem APIs cannot prove immunity to every same-account race, reparse type, network-filesystem behavior, or power loss |
| A copied or drifted Claude settings/receipt pair is treated as an active trusted gate | Bind the installation identifier, canonical root identity, exact generated bytes, launch arguments, and packaged adapter in a closed receipt; the implemented invocation verifier uses matching bounded identity-fenced snapshots, rejects any operation lock, recomputes current artifacts, and denies before providers on mismatch; retain activation `unproven` | Root binding is not authentication, a same-account writer can replace runtime bytes, and higher-authority or selected settings can suppress the project hook |
| Claude reads a different project-local settings file than AgentHawk's root-fixed candidate | Require exact canonical-root startup for the first candidate and independently test Windows, POSIX, nested starts, linked worktrees, SDK, IDE/desktop, and bare/excluded-source modes before any support row changes | Current host rules keep local settings with shared settings on Windows and other exceptional layouts, redirect linked worktrees to the main checkout root, and may retain older or SDK-resolved starting-directory files additively |
| Bash-only coverage is generalized to Windows PowerShell | Match canonical `Bash|PowerShell`, preserve distinct dialects, and keep PowerShell dependency admission unsupported until a separate restricted grammar and exact-host row pass | Alternate tools, aliases, scripts, or shells that do not reach a proven hook remain bypasses |
| Claude command-hook infrastructure failure is described as fail closed | Prove structured denial and exit-2 emergency denial, but document that missing executable, startup failure, non-2 error, malformed output, and host timeout continue to normal permissions; retain protected `scan`/`diff` CI as the final gate | An unavailable hook can allow the host to proceed under its own policy |
| Parallel sibling hooks or direct shell mode bypass the intended stop | Prove no alternate shell tool or direct `!` path bypasses `PreToolUse`; disclose that all matching hooks run in parallel and AgentHawk cannot prevent sibling side effects | Vendor execution order and future tool surfaces can change; a sibling hook can act before denial is known |
| Claude hook environment exposes credentials or repository secrets | Ignore the complete environment and emit no captured values; enable documented subprocess credential scrubbing in the real-host matrix and prove fake credential sentinels are absent | The documented scrub covers named credential classes, not arbitrary secrets or host-side logging |

## Unsupported claims

A successful provider result does not mean a package is safe, benign, maintained, uncompromised, or free of vulnerabilities. It means the configured registry returned a validated metadata shape for the selected coordinate at evaluation time.

A native hook does not mean AgentHawk intercepts every dependency operation, cannot be bypassed, is tamper-proof, or fails closed on every host failure. It can deny only recognized actions that reach a supported, enabled hook under the documented deployment and host-version boundary.
