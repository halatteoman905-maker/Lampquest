// Area id -> lazy builder. Builders populate an Area (meshes, collision, entities, spawns, map).
const lazy = (path) => () => import(path).then((m) => m.build);
export const AREAS = {
  lookout: lazy('./lookout.js'),
  village: lazy('./village.js'),
  moor: lazy('./moor.js'),
  testbed: () => import('../testbed.js').then((m) => m.buildTestbed),
};
// Dungeon rooms: each is its own area id (G1…G10), built from the dungeon's room table.
const room = (path, id) => () => import(path).then((m) => (area, spawn) => m.build(area, id, spawn));
for (let i = 1; i <= 10; i++) AREAS['G' + i] = room('./glassworks.js', 'G' + i);
for (let i = 1; i <= 12; i++) AREAS['C' + i] = room('./conservatory.js', 'C' + i);


// The backdrop used behind the title screen (first that exists).
export const TITLE_AREAS = ['village', 'lookout', 'testbed'];
