import type { StylesheetJson } from 'cytoscape';

export interface FlowColors {
  surface: string;
  container: string;
  containerHigh: string;
  containerHighest: string;
  onSurface: string;
  onSurfaceVariant: string;
  outline: string;
  outlineVariant: string;
  primary: string;
  tertiary: string;
}

/** Resolves Material system color tokens (CSS vars) to rgb() for the canvas renderer. */
export function themeColors(): FlowColors {
  const probe = document.createElement('span');
  document.body.appendChild(probe);
  const read = (v: string, fallback: string) => {
    probe.style.color = fallback;
    probe.style.color = `var(--mat-sys-${v}, ${fallback})`;
    return getComputedStyle(probe).color || fallback;
  };
  const c: FlowColors = {
    surface: read('surface', '#191c1d'),
    container: read('surface-container', '#1d2021'),
    containerHigh: read('surface-container-high', '#272a2b'),
    containerHighest: read('surface-container-highest', '#323536'),
    onSurface: read('on-surface', '#e1e3e3'),
    onSurfaceVariant: read('on-surface-variant', '#bfc8ca'),
    outline: read('outline', '#899294'),
    outlineVariant: read('outline-variant', '#3f484a'),
    primary: read('primary', '#4fd8eb'),
    tertiary: read('tertiary', '#ffb68a'),
  };
  probe.remove();
  return c;
}

export const BOOK_SIZE = 84;

export function flowStyles(c: FlowColors): StylesheetJson {
  return [
    {
      selector: 'node',
      style: { 'font-family': 'Roboto, sans-serif', color: c.onSurface, 'font-size': 11, 'min-zoomed-font-size': 6 },
    },
    {
      selector: 'node[kind = "book"]',
      style: {
        shape: 'round-rectangle',
        width: BOOK_SIZE,
        height: BOOK_SIZE,
        'background-color': c.containerHighest,
        'border-width': 2,
        'border-color': c.outlineVariant,
        label: 'data(label)',
        'text-valign': 'bottom',
        'text-halign': 'center',
        'text-margin-y': 6,
        'text-wrap': 'wrap',
        'text-max-width': '120px',
        'font-size': 10.5,
        // Opaque label plate so edges passing underneath don't strike through the title.
        'text-background-color': c.surface,
        'text-background-opacity': 0.92,
        'text-background-padding': '2px',
        'text-background-shape': 'roundrectangle',
      },
    },
    {
      selector: 'node[kind = "book"][cover]',
      style: { 'background-image': 'data(cover)', 'background-fit': 'cover', 'background-clip': 'node' },
    },
    { selector: 'node[kind = "book"][?finished]', style: { 'border-color': c.primary, 'border-width': 3 } },
    {
      selector: 'node[kind = "book"][!owned]',
      style: { 'border-style': 'dashed', 'border-color': c.tertiary, 'background-image-opacity': 0.55 },
    },
    {
      selector: 'node[kind = "book"]:selected',
      style: { 'border-color': c.primary, 'border-width': 4, 'overlay-color': c.primary, 'overlay-opacity': 0.12 },
    },
    {
      selector: 'node[kind = "collection"]',
      style: {
        shape: 'round-rectangle',
        'background-color': c.container,
        'background-opacity': 0.7,
        'border-width': 1.5,
        'border-color': c.outlineVariant,
        label: 'data(label)',
        'text-valign': 'top',
        'text-halign': 'center',
        'text-margin-y': -6,
        'font-size': 13,
        'font-weight': 500,
        color: c.primary,
        padding: '22px',
        'compound-sizing-wrt-labels': 'include',
      },
    },
    { selector: 'node[kind = "collection"][depth = 1]', style: { 'background-color': c.containerHigh } },
    { selector: 'node[kind = "collection"][depth >= 2]', style: { 'background-color': c.containerHighest } },
    {
      selector: 'node[kind = "collection"][!ordered]',
      style: { 'border-style': 'dashed', 'border-color': c.tertiary, color: c.tertiary },
    },
    {
      selector: 'node.cy-expand-collapse-collapsed-node',
      style: {
        label: 'data(collapsedLabel)',
        'text-valign': 'center',
        'text-margin-y': 0,
        'text-wrap': 'wrap',
        'text-max-width': '150px',
        width: 160,
        height: 64,
        'background-opacity': 1,
        'border-width': 2,
      },
    },
    { selector: 'node[kind = "junction"]', style: { width: 8, height: 8, shape: 'ellipse', 'background-color': c.outline } },
    {
      selector: 'node[kind = "empty"]',
      style: {
        width: 84,
        height: 32,
        shape: 'round-rectangle',
        'background-opacity': 0,
        'border-width': 1,
        'border-style': 'dashed',
        'border-color': c.outlineVariant,
        label: '(empty)',
        'text-valign': 'center',
        'font-size': 10,
        color: c.onSurfaceVariant,
      },
    },
    {
      selector: 'edge',
      style: {
        width: 1.8,
        'line-color': c.outline,
        'target-arrow-color': c.outline,
        'target-arrow-shape': 'triangle',
        'arrow-scale': 0.9,
        'curve-style': 'bezier',
      },
    },
    { selector: 'edge[?toJunction]', style: { 'target-arrow-shape': 'none' } },
    { selector: 'edge.cy-expand-collapse-meta-edge', style: { 'line-style': 'dashed' } },
  ];
}
