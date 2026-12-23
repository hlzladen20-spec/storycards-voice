const paths={
  home:'<path d="m3 10 9-7 9 7v10h-6v-7H9v7H3z"/>',
  cards:'<rect x="7" y="3" width="13" height="17" rx="2"/><path d="M7 6 4 7a2 2 0 0 0-1.4 2.4l3 11a2 2 0 0 0 2.4 1.4l5-1.4M11 7h5m-5 4h4"/>',
  chart:'<path d="M4 20v-6m5 6V7m6 13V4m5 16v-9"/>',
  user:'<circle cx="12" cy="7" r="3.5"/><path d="M4.5 21v-2a7.5 7.5 0 0 1 15 0v2z"/>',
  cup:'<path d="M4 9h12v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM16 10h2a2 2 0 0 1 0 4h-2M3 21h16M8 3v3m4-3v3"/>',
  briefcase:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M3 12h18m-9 0v3"/>',
  plane:'<path d="m22 3-7 18-3-8-8-3 18-7ZM12 13 22 3M5 16l-2 2m4 0-3 3"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  basket:'<path d="M3 10h18l-2 9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1zM7 10l3-6m7 6-3-6m-4 9v4m4-4v4"/>',
  civic:'<path d="m3 9 9-5 9 5zM4 20h16M7 11v6m5-6v6m5-6v6"/>',
  food:'<path d="M4 3v6a3 3 0 0 0 6 0V3M7 3v18m12 0V3c-3 2-4 5-4 9h4"/>',
  dice:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 8h.1m3.9 4h.1m3.9 4h.1"/>',
  speech:'<path d="M19 11a6 6 0 0 1-6 6H9l-4 3v-4a6 6 0 0 1-2-5 6 6 0 0 1 6-6h4a6 6 0 0 1 6 6zM8 11h6"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  flame:'<path d="M12 3c1 4 6 5 7 11a7 7 0 0 1-14 0c0-2 1-4 3-6 0 3 1 4 2 4 2-2 3-5 2-9z"/>',
  star:'<path d="m12 3 2.7 5.7 6.3.8-4.6 4.5 1.2 6.3-5.6-3-5.6 3 1.2-6.3L3 9.5l6.3-.8z"/>',
  light:'<path d="M9 18h6m-5 3h4m-5-6c0-2-3-3-3-7a6 6 0 0 1 12 0c0 4-3 5-3 7z"/>',
  headphones:'<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="4" y="13" width="4" height="7" rx="1"/><rect x="16" y="13" width="4" height="7" rx="1"/>',
  mic:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1m-7 8v3m-3 0h6"/>',
  shield:'<path d="m12 3 8 4v5c0 4-4 7-8 9-4-2-8-5-8-9V7zM8 12l3 3 5-5"/>',
  sliders:'<path d="M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-5 2v4"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  play:'<path d="m9 5 11 7-11 7z"/>',
  pause:'<path d="M9 5v14m6-14v14"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  bed:'<path d="M3 6v14m0-5h18v5M7 11h.1M11 15v-4h6a4 4 0 0 1 4 4"/>',
  boat:'<path d="M3 16h18l-3 4H6zM12 16V3l6 10h-6M10 7l-4 6h4"/>',
  taxi:'<path d="M3 17v-5l2-5h14l2 5v5M3 12h18M9 7V4h6v3M9 17h6"/><circle cx="6.5" cy="17.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/>',
  pin:'<path d="M12 21s7-6 7-12a7 7 0 0 0-14 0c0 6 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>'
};

export const topicIconNames={alltag:'cup',beruf:'briefcase',reisen:'plane',schwaechen:'target',einkaufen:'basket',politik:'civic',essen:'food',ueberraschung:'dice',rollenspiel:'speech'};

export function interfaceIcon(name){
  if(!Object.hasOwn(paths,name))return '';
  return '<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+paths[name]+'</svg>';
}

export function decorateInterfaceIcons(root){
  for(const element of root.querySelectorAll('[data-ui-icon]'))element.innerHTML=interfaceIcon(element.dataset.uiIcon);
}
