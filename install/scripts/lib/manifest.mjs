import { findOnPath, run, gitToplevel, samePath } from './platform.mjs';
import { kitRoot } from './brain.mjs';

// The brain keeps the only copy of the manifest code: its sync script records account writes
// long after the kit is removed, and both sides must read and hash the same way.
export {
  COMPLETE_BLOCK,
  COPY_MARKER,
  TOOLS,
  removeBlocks,
  hashPath,
  manifestPath,
  readManifest,
  recordInManifest,
} from '../../../brain/system/scripts/sync-skills.mjs';

// A downloaded archive has no git history, and a kit unpacked inside another repository
// must not report that repository's commit.
export function kitCommit(env = process.env) {
  const top = gitToplevel(kitRoot, env);
  if (!top || !samePath(top, kitRoot)) return null;
  const result = run(findOnPath('git', env), ['-C', kitRoot, 'rev-parse', 'HEAD'], { env });
  return result.ok && result.stdout ? result.stdout : null;
}
