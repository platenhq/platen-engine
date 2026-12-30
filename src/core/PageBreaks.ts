import { getPageBoundary, PageGeometry, pageForOffset } from './PageFlow';

/**
 * Attribute the host renders on its own page break element. The element must be a plain
 * block and a direct child of the editable content.
 */
export const PAGE_BREAK_ATTRIBUTE = 'data-platen-page-break';

/** Attribute the engine puts on its own content wrapper, to scope its page break rules. */
export const PAGE_FLOW_ATTRIBUTE = 'data-platen-flow';

/**
 * Minimum height of each forced page break, given their tops in document order, in flow
 * coordinates. Each break fills the rest of its page and ends halfway down the bottom
 * margin, so the next line lands in the dead zone and the ordinary spacer moves it to the
 * next page. Ending in the middle of the margin, not on the boundary, keeps the following
 * text still while content above the break moves by a line, until the next measurement.
 */
export function getPageBreakHeights(breakTops: number[], geometry: PageGeometry): number[] {
  let endedPage = 0;
  return breakTops.map((top) => {
    // A break after another ends a page of its own, even when it still sits beside it.
    endedPage = Math.max(pageForOffset(top, geometry).pageNumber, endedPage + 1);
    const end = getPageBoundary(endedPage, geometry) + geometry.margins.bottom / 2;
    return Math.max(0, Math.round(end - top));
  });
}

/**
 * Style rules giving each break its height. Breaks are matched by their position among
 * the breaks, so adding other blocks never points a rule at the wrong element.
 * `depth` is the number of elements between the flow wrapper and the breaks.
 */
export function buildPageBreakStyles(heights: number[], scopeId: string, depth = 1): string {
  const scope = `[${PAGE_FLOW_ATTRIBUTE}="${scopeId}"]>${'*>'.repeat(Math.max(0, depth))}`;
  return heights
    .map(
      (height, index) =>
        `${scope}[${PAGE_BREAK_ATTRIBUTE}]:nth-child(${index + 1} of [${PAGE_BREAK_ATTRIBUTE}])` +
        `{box-sizing:border-box!important;min-height:${height}px!important}`
    )
    .join('');
}
