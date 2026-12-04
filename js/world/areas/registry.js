// Area id -> lazy builder. Builders populate an Area (meshes, collision, entities, spawns, map).
const lazy = (path) => () => import(path).then((m) => m.build);
export const AREAS = {
  lookout: lazy('./lookout.js'),
  village: lazy('./village.js'),
  moor: lazy('./moor.js'),
  testbed: () => import('../testbed.js').then((m) => m.buildTestbed),
};

// The backdrop used behind the title screen (first that exists).
export const TITLE_AREAS = ['village', 'lookout', 'testbed'];
