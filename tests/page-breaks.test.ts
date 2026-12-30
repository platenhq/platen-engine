import { describe, expect, it } from 'vitest';
import { buildPageBreakStyles, getPageBreakHeights } from '../src/core/PageBreaks';
import { resolvePageGeometry } from '../src/core/PageFlow';

describe('PageBreaks', () => {
  // US Letter: page k's printable area ends at k * 1076 - 212; breaks end 48px below that.
  const letter = resolvePageGeometry();

  it('fills the rest of the page from a break in the middle or at the top', () => {
    expect(getPageBreakHeights([300], letter)).toEqual([612]);
    expect(getPageBreakHeights([0], letter)).toEqual([912]);
    expect(getPageBreakHeights([1076], letter)).toEqual([912]);
  });

  it('ends the page above when a break starts in a dead zone', () => {
    expect(getPageBreakHeights([870], letter)).toEqual([42]);
    expect(getPageBreakHeights([1000], letter)).toEqual([0]);
  });

  it('gives every break a page of its own', () => {
    // Before the first break has its height, the second is still on the same page.
    expect(getPageBreakHeights([100, 133], letter)).toEqual([812, 1855]);
    // Afterwards it starts where the first one ends.
    expect(getPageBreakHeights([100, 912, 1988], letter)).toEqual([812, 1076, 1076]);
  });

  it('handles breaks on separate pages independently', () => {
    expect(getPageBreakHeights([100, 1500, 4000], letter)).toEqual([812, 488, 140]);
  });

  it('ends exactly at the boundary without margins or gutter', () => {
    const bare = resolvePageGeometry({ margins: { top: 0, bottom: 0 }, deskGutter: 0 });
    expect(getPageBreakHeights([200], bare)).toEqual([856]);
  });

  it('returns whole pixels', () => {
    expect(getPageBreakHeights([300.4], letter)).toEqual([612]);
  });

  it('builds one scoped rule per break, in order', () => {
    expect(buildPageBreakStyles([612, 40], 'a:1', 2)).toBe(
      '[data-platen-flow="a:1"]>*>*>[data-platen-page-break]' +
        ':nth-child(1 of [data-platen-page-break])' +
        '{box-sizing:border-box!important;min-height:612px!important}' +
        '[data-platen-flow="a:1"]>*>*>[data-platen-page-break]' +
        ':nth-child(2 of [data-platen-page-break])' +
        '{box-sizing:border-box!important;min-height:40px!important}'
    );
    expect(buildPageBreakStyles([], 'a')).toBe('');
  });
});
