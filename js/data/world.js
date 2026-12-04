// Lamp posts (checkpoints + fast travel) and dungeon metadata.
export const POSTS = [
  { id: 'lookout', area: 'lookout', name: 'The Lookout Lamp' },
  { id: 'square', area: 'village', name: 'Kettlebrook Square' },
  { id: 'road', area: 'moor', name: 'West Road' },
  { id: 'glass', area: 'moor', name: 'Glassworks Yard' },
  { id: 'fields', area: 'moor', name: 'Bellwether Fields' },
  { id: 'fen', area: 'moor', name: 'Mirewillow Fen' },
  { id: 'cinder', area: 'moor', name: 'The Cinderscar' },
];

export const DUNGEONS = {
  glassworks: { name: 'Old Glassworks', lamp: 'Kiln Lamp', flag: 'gl1', entry: 'G1', exitArea: 'moor', exitSpawn: 'glassworksDoor' },
  conservatory: { name: 'Overgrown Conservatory', lamp: 'Verdant Lamp', flag: 'gl2', entry: 'C1', exitArea: 'moor', exitSpawn: 'conservatoryDoor' },
  spire: { name: 'Hollow Spire', lamp: 'Crown Lamp', flag: 'ending', entry: 'S1', exitArea: 'moor', exitSpawn: 'spireDoor' },
};
