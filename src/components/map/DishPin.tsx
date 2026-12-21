import type { RenderedMapNode } from '@/lib/geo/clustering';

const FALLBACK_DISH_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#F4F4F1"/><circle cx="32" cy="34" r="18" fill="#DFDFDA"/><circle cx="32" cy="34" r="11" fill="#FFFFFF"/></svg>`
  );

const DIETARY_RING: Record<string, string> = {
  veg: '#16A34A',
  egg: '#D97706',
  non_veg: '#DC2626',
};

function shortenDishLabel(name: string): string {
  const cleaned = name
    .replace(/^Leaf-Bowl\s+/i, '')
    .replace(/^Green-Masala\s+/i, '')
    .replace(/^Classic\s+/i, '')
    .replace(/^Heritage\s+/i, '')
    .replace(/^Warm Ghee\s+/i, '')
    .replace(/^Open\s+/i, '')
    .replace(/^Temple-Style\s+/i, '')
    .replace(/^Evening\s+/i, '')
    .replace(/^Hot Bakery\s+/i, '')
    .replace(/^Toasted\s+/i, '');
  if (cleaned.length <= 18) return cleaned;
  return cleaned.split(/\s+/).slice(0, 2).join(' ');
}

/**
 * Creates a rich, editorial circular food pin for MapLibre.
 * - Large high-contrast dish thumbnail (56px–62px) with warm shadow & anchor tail
 * - Fanned secondary peeking photo on stacked/cluster pins so it reads like a food deck
 * - Crisp dish-name caption pill so the map immediately reads as FOOD, not GIS
 */
export function createDishPinElement(
  node: RenderedMapNode,
  isSelected: boolean,
  onClick: (node: RenderedMapNode) => void,
  options?: { animate?: boolean; staggerIndex?: number; showLabel?: boolean }
): HTMLDivElement {
  // Outer root belongs strictly to MapLibre's positioning transform
  const root = document.createElement('div');
  root.className = 'nomid-marker-root';
  root.setAttribute('data-selected', isSelected ? 'true' : 'false');

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'nomid-pin-wrapper';
  button.setAttribute('data-selected', isSelected ? 'true' : 'false');
  button.setAttribute('data-show-label', options?.showLabel === false ? 'false' : 'true');
  button.setAttribute('data-node-id', node.id);
  if (options?.animate) {
    button.setAttribute('data-animate', 'true');
    const delayMs = Math.min((options.staggerIndex ?? 0) * 20, 200);
    button.style.animationDelay = `${delayMs}ms`;
  }

  const label =
    node.kind === 'single'
      ? `${node.representative.dish_name} at ${node.representative.place_name}`
      : node.kind === 'stack'
        ? `${node.count} dishes at ${node.representative.area}`
        : `${node.count} dishes around ${node.representative.area}`;
  button.setAttribute('aria-label', label);
  button.title = label;

  const diameter = node.kind === 'cluster' ? 60 : node.kind === 'stack' ? 56 : 50;

  const frame = document.createElement('div');
  frame.className = 'nomid-pin-frame';
  frame.style.width = `${diameter}px`;
  frame.style.height = `${diameter}px`;

  // Fanned secondary photo + subtle living hotspot halo behind stacked / cluster pins
  if (node.kind === 'stack' || node.kind === 'cluster') {
    const halo = document.createElement('span');
    halo.className = 'nomid-cluster-halo';
    frame.appendChild(halo);

    const secondDish =
      node.dishes.find((d) => d.thumb_url !== node.representative.thumb_url) ??
      node.dishes[1];
    if (secondDish) {
      const peek = document.createElement('img');
      peek.src = secondDish.thumb_url || FALLBACK_DISH_SVG;
      peek.alt = '';
      peek.className = 'nomid-pin-peek';
      const peekSize = Math.round(diameter * 0.78);
      peek.style.width = `${peekSize}px`;
      peek.style.height = `${peekSize}px`;
      peek.style.right = '-11px';
      peek.style.top = '3px';
      peek.style.transform = 'rotate(10deg)';
      frame.appendChild(peek);
    }
  }

  const circle = document.createElement('div');
  circle.className = 'nomid-pin-circle';
  circle.style.width = `${diameter}px`;
  circle.style.height = `${diameter}px`;

  const img = document.createElement('img');
  img.src = node.representative.thumb_url || FALLBACK_DISH_SVG;
  img.alt = '';
  img.width = diameter;
  img.height = diameter;
  img.loading = 'eager';
  img.decoding = 'async';
  img.style.width = '100%';
  img.style.height = '100%';
  img.style.objectFit = 'cover';
  img.style.display = 'block';
  img.onerror = () => {
    img.src = FALLBACK_DISH_SVG;
  };
  circle.appendChild(img);
  frame.appendChild(circle);

  // Dietary dot on single dish pins
  if (node.kind === 'single') {
    const dot = document.createElement('span');
    dot.style.position = 'absolute';
    dot.style.bottom = '1px';
    dot.style.right = '0px';
    dot.style.width = '15px';
    dot.style.height = '15px';
    dot.style.borderRadius = '3.5px';
    dot.style.background = '#FFFFFF';
    dot.style.border = `1.5px solid ${DIETARY_RING[node.representative.dietary] ?? '#16A34A'}`;
    dot.style.display = 'flex';
    dot.style.alignItems = 'center';
    dot.style.justifyContent = 'center';
    dot.style.boxShadow = '0 2px 5px rgba(12,12,9,0.18)';

    const inner = document.createElement('span');
    inner.style.width = '7px';
    inner.style.height = '7px';
    inner.style.borderRadius = '9999px';
    inner.style.background = DIETARY_RING[node.representative.dietary] ?? '#16A34A';
    dot.appendChild(inner);
    frame.appendChild(dot);
  } else {
    const badge = document.createElement('span');
    badge.className = 'nomid-pin-badge';
    badge.textContent = `${node.count}`;
    frame.appendChild(badge);
  }

  button.appendChild(frame);

  // Subtle triangular anchor tip
  const tail = document.createElement('span');
  tail.className = 'nomid-pin-tail';
  button.appendChild(tail);

  // Crisp dish/food-street label directly under the pin
  const caption = document.createElement('span');
  caption.className = 'nomid-pin-label';
  caption.textContent =
    node.kind === 'single'
      ? shortenDishLabel(node.representative.dish_name)
      : node.kind === 'stack'
        ? node.representative.area.replace(/ Food Street$/i, '')
        : `${node.count} bites · ${node.representative.area.split(' ')[0]}`;
  button.appendChild(caption);

  button.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick(node);
  });

  root.appendChild(button);
  return root;
}
