// Only these projections may cross from the owning EBUS module into education.
export const nativeSources = {
  inventory: ['inventoryItems', 'name', 'availableQuantity'],
  package: ['packages', 'name', 'items'],
  device: ['interactiveDevices', 'name'],
  track: ['learningTracks', 'title', 'lessons'],
  rdProject: ['rdProjects', 'title'],
  course: ['makerClasses', 'name'],
  event: ['events', 'name'],
  quotation: ['quotations', 'eventName']
};

export function nativeReference(kind, id, source, asOf) {
  const row = {kind, id, name:String(source.name || source.title || source.eventName || id), asOf};
  if(kind === 'inventory' && Number.isFinite(source.availableQuantity))row.quantity = source.availableQuantity;
  if(kind === 'package')row.items = (source.items || []).map(({itemId,quantity})=>({itemId,quantity}));
  if(kind === 'track')row.lessons = (source.lessons || []).map(({id,title})=>({id,title}));
  return row;
}
