// Adds each file's version to its address (see tools/stamp.py), so models and pictures always match the code. Imported first.
import { DefaultLoadingManager } from 'three';
const versions = globalThis.__versions || {};
DefaultLoadingManager.setURLModifier((u) => (versions[u] ? `${u}?v=${versions[u]}` : u));
