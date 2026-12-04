// Area id -> lazy builder. Builders populate an Area (meshes, collision, entities, spawns, map).
export const AREAS = {
  testbed: () => import('../testbed.js').then((m) => m.buildTestbed),
};

// The backdrop used behind the title screen (first that exists).
export const TITLE_AREAS = ['village', 'testbed'];
