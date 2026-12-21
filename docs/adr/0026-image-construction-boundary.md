# ADR 0026: fixed image construction and daemon admission

## Status

Archive-only work selected under delegated maintenance. PR #67 delivered
four fixed OCI layout documents in memory. PR #68 delivered ordered diff ID
measurement. The hosted command now writes and verifies a private base archive.
Daemon admission remains deferred.
No privileged changes, image loading or execution are authorized.

## Archive profile and independent readback

Reviewed 2026-12-21 UTC against the Open Container Initiative
[image layout v1.1.1](https://github.com/opencontainers/image-spec/blob/v1.1.1/image-layout.md)
and IEEE/Open Group [pax ustar format](https://man7.org/linux/man-pages/man1/pax.1p.html).
OCI defines the layout files and content-addressed blobs. The ustar format
defines 512-byte headers, octal fields, unsigned checksums and block padding.
This local profile pairs them without asserting loader compatibility.

The hosted command retains eight private compressed snapshots from the same
verification run through serialization (409,613,156 bytes combined). After all
eight measurements and final source checks, exclusively create base.tar in the
private directory. Use 12 regular entries in order, with implicit directories:
oci-layout, index.json, manifest and configuration blobs, then eight opaque
compressed blobs. Use mode 0600, zero uid, gid and mtime and no extensions.
Write at most 410,000,000 bytes in transfers up to 64 KiB within the existing
262,144-operation and 20-minute budgets. The 30-minute hosted job owns cleanup.

Sync and close before reopening. The independent reader takes sizes and names
only from fresh trusted inputs. Compare all header bytes including checksums,
the four exact documents and each compressed digest. Require zero padding, two
zero blocks, exact EOF and matching whole-archive size and SHA-256. Fence both
handles and paths and repeat the nine-file inventory and identity checks.
Retain uncertain state and preserve closure_unconfirmed precedence. The archive
receipt is a measurement only. Revert this extension to restore layer-only CI.

## Measuring the eight declared diff IDs

On the final ADR 0025 reread, copy one compressed layer at a time into private
memory (at most 211,662,335 bytes each, 409,613,156 bytes total). Require its
size, SHA-256, EOF, identity and confirmed file close before decoding. Compare
the SHA-256 of all decoded bytes with the corresponding private configuration
entry. Require all eight matches and the final storage checks for success.
No uncompressed output is stored or parsed as tar.

Use 64 KiB input and output chunks, at most 65,536 output events per layer,
1 GiB decoded per layer and 2 GiB total. These are acceptance ceilings, not
predictions from the gzip trailer. Retain the 262,144 I/O operation budget,
20-minute verifier deadline and 30-minute job limit. Stop on error or abort,
destroy the decoder and require close within five seconds of teardown.
Unconfirmed closure overrides the first failure. Leave the private compressed
files to disposable runner teardown. A failed measurement grants no evidence.

Sources reviewed 2026-12-20 UTC

- Open Container Initiative, [image configuration v1.1.1](https://github.com/opencontainers/image-spec/blob/v1.1.1/config.md).
  A DiffID covers uncompressed layer bytes. Matching the declaration leaves
  tar semantics and provenance outside this check.
- IETF, [RFC 1952 section 2.3](https://www.rfc-editor.org/rfc/rfc1952.html#section-2.3).
  Gzip permits multiple members and optional fields. This fixed profile admits
  one nonempty DEFLATE member and checks CRC32 and ISIZE. Reject reserved
  bits. Bound the complete header to 4 KiB, verify extra-field lengths and
  optional header CRC, and require terminators on any name or comment.
  Never use those fields as paths, commands or diagnostic text.
- Node.js, [zlib](https://nodejs.org/api/zlib.html). Raw inflate exposes consumed
  input via bytesWritten. Require exact body consumption to exclude padding and
  concatenation. Test the supported Node versions with malformed and extra bytes.

## Archive metadata plan and acceptance criteria

Use only ADR 0024 private metadata and ADR 0025's descriptor plan. Emit OCI
layout 1.0.0, a single untagged index entry, one manifest with eight ordered
gzip descriptors and a new linux/amd64 configuration. Preserve declared diff
IDs only. Select user 10001:10001, PATH only and disabled health checks. Omit
commands, entrypoints and all other inherited fields. Limit each document to
8 KiB, with four documents and no filesystem, decompression or daemon operations.
Check exact bytes, sizes, hashes, ordering, forgery rejection and mutation
independence offline. Revert the development module and tests to roll back.

Reviewed 2026-12-19 UTC against OCI v1.1.1
[layout](https://github.com/opencontainers/image-spec/blob/v1.1.1/image-layout.md),
[manifest](https://github.com/opencontainers/image-spec/blob/v1.1.1/manifest.md)
and [configuration](https://github.com/opencontainers/image-spec/blob/v1.1.1/config.md).
These specify content addressing and ordered layers. Healthcheck is a Docker
extension. This profile makes no loader compatibility claim.

PR #66 delivered ADR 0025 as `e291b150cad3f0ed0de1000b1234d32ae187270a`, reviewed
head `e29125e06d201c0d00acd3dc91c572268f9baf22`. All nine exact-head and nine
exact-merge checks passed. On 2026-09-14, local/remote main and those nine checks
were reverified; no open PR or issue existed. The prior gate measured eight
compressed blobs, not uncompressed layers or an image accepted by a daemon.

## Primary-source findings

Sources were accessed on 2026-09-14. Version-specific observations are not promises
about future hosted images or a currently running daemon.

1. Docker, [Dockerfile reference: ONBUILD](https://docs.docker.com/reference/dockerfile/#onbuild):
   downstream `FROM` processing can execute inherited build triggers. Omitting
   an explicit `RUN` does not prove non-execution. Avoid the Dockerfile frontend
   rather than trying to infer absence of execution from a finished image.
2. OCI, [image configuration v1.1.1](https://github.com/opencontainers/image-spec/blob/v1.1.1/config.md):
   runtime configuration and ordered filesystem diff IDs are distinct. A diff ID
   hashes uncompressed layer tar bytes; the image ID hashes configuration bytes.
   Generate new closed configuration instead of inheriting Node/Yarn defaults.
3. Docker, [image load](https://docs.docker.com/reference/cli/docker/image/load/)
   and [image import](https://docs.docker.com/reference/cli/docker/image/import/):
   loading an image archive is not importing a flattened root filesystem.
   Select a single-image, untagged archive; exclude URL import and remote sources.
4. Moby, [28.0.4 loader source](https://github.com/moby/moby/blob/v28.0.4/image/tarexport/load.go):
   loading can reuse a cached chain and compares registered layer diff IDs.
   Therefore successful loading cannot substitute for independent measurement
   of every supplied compressed and uncompressed byte stream.
5. GitHub, [Ubuntu 24.04 inventory at cf6f08e](https://github.com/actions/runner-images/blob/cf6f08e1bc2b902d44a33500d2c4c63b65882bce/images/ubuntu/Ubuntu2404-Readme.md):
   image `20260907.300.1` lists Docker client/server 28.0.4. The actual PR #66
   [post-merge layer run](https://github.com/nafiyad/AgentHawk/actions/runs/34772258719)
   identifies this runner image, but did not query or use Docker. The current
   [Ubuntu 26.04 preview inventory at 90ebb6f](https://github.com/actions/runner-images/blob/90ebb6f508835349239c3823c663eba7af98f23d/images/ubuntu/Ubuntu2604-Readme.md)
   lists image `20260907.131.1` with Docker 29.4.2; changing the runner label alone
   does not establish the later archive-fix baseline.
6. Moby, [GHSA-hfg8-hc9c-6c3h](https://github.com/moby/go-archive/security/advisories/GHSA-hfg8-hc9c-6c3h),
   published 2026-08-11: crafted tar archives can escape the extraction destination.
   The advisory lists the `go-archive` package below 0.2.2 as affected and 0.3.0
   as patched. Docker's [29.7.0 release notes](https://docs.docker.com/engine/release-notes/29/#2970)
   record the 0.3.0 update for CVE-2026-17106. This research has not established
   an exact affected-version mapping for Docker 28.0.4's older embedded archive
   implementation, nor an exploit in our pinned blobs. Do not assert either.
7. Moby, [GHSA-x86f-5xw2-fm2r](https://github.com/moby/moby/security/advisories/GHSA-x86f-5xw2-fm2r):
   compressed container archive upload can execute a container-supplied binary
   with daemon privileges in affected versions below 29.5.1. Exclude `docker cp`
   and container archive upload entirely as a conservative design choice. The
   advisory explicitly excludes ordinary uncompressed `docker cp`; this is not
   a claim that every copy operation or image loading is exploitable.
8. Docker, [Engine security](https://docs.docker.com/engine/security/) and
   [rootless mode](https://docs.docker.com/engine/security/rootless/): daemon
   authority and its host configuration remain security-sensitive. Rootless mode
   has its own prerequisites; it is not a silently interchangeable compatibility
   fix. A patched version still does not make a daemon or kernel universally safe.
9. Moby, [28.0.4 image routes](https://github.com/moby/moby/blob/v28.0.4/api/server/router/image/image_routes.go)
   and [Engine API changelog](https://github.com/moby/moby/blob/master/api/docs/CHANGELOG.md):
   loader failures can be encoded in the response stream, and API 1.52 can omit
   unset image configuration fields including volumes and build triggers. Require
   complete response validation and a separately reviewed representation profile.

Confidence is high in these primary-source statements and the recorded runner
inventory, not in unmeasured daemon behavior. There was no Docker invocation,
service change, layer download, extraction, image load or vendor execution during
this research. The production dependency-evaluation path is unchanged.

## Deferred daemon option

A future decision could authorize a separately reviewed, pinned and authenticated patched
Docker baseline only inside a fresh, secretless GitHub-hosted Linux job. Its
acquisition, package/dependency inventory, service or private-daemon lifecycle,
API profile, cancellation and cleanup must be specified and independently reviewed
before implementation. Do not choose an unbounded latest version, add a
convenience installer or reuse a workstation daemon. Package-source authentication
and exact installed-version verification must precede daemon use.

The authority requested is limited to any necessary privileged package/service
changes in that disposable CI VM. It excludes owner-machine changes, self-hosted
infrastructure, privileged containers, extra container capabilities, vendor
execution, repository/security settings, image publication and release authority.
No bootstrap recipe or exact version has yet been approved. Recheck current
advisories and compatibility when the decision is made; 29.7.0 is evidence of one
fix, not a blanket recommendation or permanent minimum-safe-version claim.

The selected prerequisite is archive-only. Archive-only construction can advance serialization
and independent stored-byte verification without daemon access, but cannot claim
daemon acceptance or image preparation. Switching to a VM architecture or a new
builder/runtime requires a separate design decision. Do not silently accept an
unreviewed older daemon to finish this milestone.

## Longer-term construction design (deferred)

Start with a sanitized fixed base image only, not the full Claude fixture image.
This avoids combining daemon admission with new runtime/vendor authority bridges,
roughly 343 MB of authenticated vendor rereads and driver/helper provenance in one
PR. The later complete image must still bind fresh own-runtime and vendor inputs.

1. Obtain the genuine production ADR 0025 result and its private metadata/layer
   observations. Reject public receipts, cloned results, caller pins and synthetic
   test-instance results. Independently reopen and remeasure the full stored
   inventory with the existing owner/mode/link/identity/EOF and settlement fences.
2. Independently verify uncompressed layer diff IDs through bounded streaming
   decompression into a hash/count sink, not a filesystem extractor. Fix per-layer
   and aggregate output, chunk, operation and time bounds in the implementation
   plan before code. Validate complete compressed input and decompressor closure;
   truncation, excess input, framing ambiguity and limit exhaustion reject.
3. Serialize a fresh deterministic, closed Linux/amd64 configuration referencing
   exactly the eight measured diff IDs. Exclude inherited environment, commands,
   build triggers, volumes, ports and labels. Fix a non-root user, PATH-only
   environment and disabled healthcheck. The exact dormant entrypoint/command
   profile must be reviewed; this base contains no claimed fixture driver.
4. Produce one fresh private single-image archive with no tags or remote layer
   references. Reassess loader compatibility separately against an approved
   daemon source/API and real hosted observations. Bound member names/counts, headers,
   output bytes and all I/O. Use only generated regular-file/directory headers;
   embedded base gzip blobs remain opaque to the outer archive writer.
5. Independently reopen and verify complete archive inventory, metadata bytes,
   relationships, hashes, padding and EOF before any daemon request. Partial or
   changed output is retained and never adopted as success. A private observation
   records a point-in-time measurement, not immunity to a same-account writer.
6. In the approved disposable host only, load the verified archive through a
   fixed local endpoint with no ambient Docker contexts, credentials, plugins,
   proxy environment or remote service. Bound the entire response and require
   explicit complete success; HTTP success alone is insufficient. Do not evaluate
   Dockerfiles, pull images, create/start containers or publish artifacts.
7. Independently inspect the expected configuration digest, platform, exact
   ordered diff IDs and closed security configuration. API absent/null differences
   require a named reviewed representation; never blanket-default missing state.
   Container HostConfig compatibility stays with the later container-create gate.
8. Mint a narrowly named `baseImagePrepared` observation only after confirmed
   completion and final checks. Keep full fixture `imagePrepared`, `executed`,
   `isolated`, `portableRuntime` and `nativeSupport` false. No result authorizes
   launch. Uncertain daemon completion is `closure_unconfirmed`, not success from
   killing a client; perform no later mutation after that state.

## Acceptance and delivery plan

Adversarial tests must cover capability forgery/cross-instance use, source and
archive mutation, missing/extra/reordered entries, metadata/hash/diff-ID mismatch,
partial I/O and extra EOF, decompression bombs and malformed framing, inherited
configuration, unsupported daemon/API versions, output limits, HTTP-success error
records, false completion, wrong inspected image, cancellation at every boundary,
late closure and sticky first-cause/unconfirmed-settlement precedence.

Expected implementation files are narrowly scoped development modules and tests
for base-archive composition, independent archive reading, approved daemon
admission/inspection and hosted workflow; strict development checking, coverage
inventory, this ADR, roadmap, implementation plan and threat model are updated.
Exact names, numerical resource budgets and the bootstrap trust chain remain part
of the pre-code design gate. The audit repair updates existing dependency pins
and the measured runtime budget in ADRs 0021 and 0023. No new runtime dependency,
CLI behavior, native-support or release change is intended.

Require focused tests, independent security review, lint, package and explicit
development typechecks, complete tests/coverage, build, package verification, CLI
smokes, dependency audit, full diff review and exact staged-file secret scanning
before any feature push. A draft PR must receive exact-head independent approval
and every discovered check; normal merge then requires exact-main/post-merge
verification. Offline fixture success is not evidence of actual daemon admission.

Rollback is a reviewed revert of the unreleased feature, never history rewriting
or a direct-main repair. Retain uncertain local outputs; no recursive deletion.
Any approved CI bootstrap must prove its own bounded lifecycle, and uncertain
daemon state relies on disposable-job teardown rather than a fabricated cleanup
claim. No owner-machine recovery action is authorized by this proposal.
