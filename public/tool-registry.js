/* One-world tool catalog: the standalone host owns shortcuts and routes each action once.
 * Desktop/phone hosts can consume the same descriptors; legacy vendor modes remain intact.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.HavocTools = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  const tool = (id, name, group, color, route, description, opts = {}) =>
    Object.freeze({ id, name, group, color, route, description, ...opts });
  const tools = Object.freeze([
    tool('grab', 'Grab', 'Forces', '#7cf7d4', 'rigid', 'Pull, drag and throw physical objects', { key: '1', rigid: 'grab' }),
    tool('blast', 'Blast', 'Forces', '#ff7a3d', 'rigid', 'Impulse, debris and a real material shockwave', { key: '2', rigid: 'blast' }),
    tool('fire', 'Fire', 'Matter', '#ff7a1f', 'cells', 'Burns fuel and spreads through the material world', { key: '3', material: 'FIRE' }),
    tool('water', 'Water', 'Matter', '#4c8df6', 'cells', 'Flows, pools and extinguishes flames', { key: '4', material: 'WATER' }),
    tool('sand', 'Sand', 'Matter', '#d6b670', 'cells', 'Falls and settles naturally', { key: '5', material: 'SAND' }),
    tool('lava', 'Lava', 'Matter', '#ef5a12', 'cells', 'Hot molten rock that reacts with water', { key: '6', material: 'LAVA' }),
    tool('acid', 'Acid', 'Matter', '#7be040', 'cells', 'Corrosive liquid and fumes', { key: '7', material: 'ACID' }),
    tool('ice', 'Ice', 'Matter', '#a8d6f0', 'cells', 'Freezes nearby water and melts with heat', { key: '8', material: 'ICE' }),
    tool('snow', 'Snow', 'Matter', '#dfe8f7', 'cells', 'Piles up and melts in warmth', { key: '9', material: 'SNOW' }),
    tool('oil', 'Oil', 'Matter', '#a07a4a', 'cells', 'Floats over water and catches fire', { material: 'OIL' }),
    tool('wood', 'Wood', 'Matter', '#9a6a40', 'cells', 'Combustible supports and debris', { material: 'WOOD' }),
    tool('stone', 'Stone', 'Matter', '#8c8f98', 'cells', 'Dense, durable barriers', { material: 'STONE' }),
    tool('steam', 'Steam', 'Matter', '#c9ced8', 'cells', 'Rises and condenses', { material: 'STEAM' }),
    tool('plant', 'Plant', 'Life', '#2f9e55', 'cells', 'Grows with water and warmth', { material: 'PLANT' }),
    tool('lightning', 'Lightning', 'Energy', '#cfd9ff', 'cells', 'Strike, heat and fuse materials', { action: 'strike' }),
    tool('firework', 'Firework', 'Energy', '#ff5ad2', 'cells', 'Launch an airborne burst', { action: 'firework' }),
    tool('powder', 'Gunpowder', 'Energy', '#8a8580', 'cells', 'Combustible powder', { material: 'POWDER' }),
    tool('bomb', 'Bomb', 'Forces', '#ffb347', 'rigid', 'Drop a bomb with a fuse', { rigid: 'bomb' }),
    tool('vac', 'Vacuum', 'Forces', '#9ad1ff', 'rigid', 'Pull loose objects and matter inward', { rigid: 'vac' }),
    tool('fan', 'Fan', 'Forces', '#b8f2e6', 'rigid', 'Blow debris and materials', { rigid: 'fan' }),
    tool('glass', 'Glass pane', 'Structures', '#a6d7df', 'rigid', 'Shatter into physical shards', { rigid: 'holo' }),
    tool('volcano', 'Volcano', 'Forces', '#ff6b3d', 'rigid', 'Erupt from below', { rigid: 'volcano' }),
    tool('hole', 'Black hole', 'Forces', '#b28cff', 'rigid', 'Pull debris and matter inward', { rigid: 'hole' }),
    tool('gravity', 'Zero-G', 'Forces', '#ffe066', 'rigid', 'Toggle gravity on floating objects', { rigid: 'zerog', immediate: true }),
    tool('quake', 'Collapse', 'Forces', '#ff3b3b', 'rigid', 'Bring down unstable structures', { rigid: 'quake', immediate: true }),
    tool('rain', 'Rain', 'Weather', '#5cc8ff', 'ambient', 'Real water falling into the persistent world', { ambient: 'rain', immediate: true }),
    tool('snowfall', 'Snowfall', 'Weather', '#dfe8f7', 'ambient', 'Natural falling snow', { ambient: 'snow', immediate: true }),
    tool('erase', 'Eraser', 'Matter', '#ffffff', 'cells', 'Clear a small area of material', { action: 'erase' })
  ]);
  const byId = Object.freeze(Object.fromEntries(tools.map(t => [t.id, t])));
  const byKey = Object.freeze(Object.fromEntries(tools.filter(t => t.key).map(t => [t.key, t])));
  return Object.freeze({ tools, byId, byKey, groups: Object.freeze([...new Set(tools.map(t => t.group))]) });
});
