export const WORKSPACES = Object.freeze([
  Object.freeze({
    id: 'medals',
    name: 'Medal Studio',
    category: 'Events & awards',
    description: 'Design detailed, multicolor, single- or double-sided medals with ribbon attachments, live pricing, print checks, and production exports.',
    href: './workspaces/medals/',
    status: 'ready',
    action: 'Open studio',
    visual: 'medal',
    capabilities: ['3D direct editing', 'Image to objects', '3MF · STL · STEP · PDF'],
  }),
  Object.freeze({
    id: 'voronoi',
    name: 'Voronoi lattice',
    category: 'Generative structures',
    description: 'Turn an STL into an organic cellular structure. Explore true internal 3D lattices, surface networks, and extruded patterns with a live cutaway view.',
    href: './workspaces/voronoi/',
    status: 'ready',
    action: 'Open studio',
    visual: 'voronoi',
    capabilities: ['STL import', '3D volume & surface lattices', 'Binary STL'],
  }),
  Object.freeze({
    id: 'trailtile',
    name: 'Zdoláno',
    category: 'Runs & places',
    description: 'Turn a run, a hike, a city, or a single building into a 3D map for the wall. Upload the file from your watch or draw a route, choose colors and a frame, or a way to paint it by hand, and see every detail.',
    href: './workspaces/trailtile/',
    status: 'ready',
    action: 'Open studio',
    visual: 'trailtile',
    capabilities: ['GPX · FIT · TCX import', 'Mountains & city buildings', '3MF · STL'],
  }),
  Object.freeze({
    id: 'skadis',
    name: 'Skådis Organizer Studio',
    category: 'Home & workshop',
    description: 'A focused parametric workspace for IKEA Skådis holders, trays, hooks, and custom tool organizers.',
    status: 'planned',
    action: 'Coming next',
    visual: 'skadis',
    capabilities: ['Board-safe fittings', 'Parametric compartments', 'Material-aware walls'],
  }),
  Object.freeze({
    id: 'custom',
    name: 'Custom Product Studio',
    category: 'Creator workspace',
    description: 'A planned reusable studio for makers who want to publish their own guided parametric product configurator.',
    status: 'planned',
    action: 'Planned',
    visual: 'custom',
    capabilities: ['Guided parameters', 'Reusable design tools', 'Future ordering'],
  }),
]);

export function workspaceById(id) {
  return WORKSPACES.find(workspace => workspace.id === id) || null;
}
