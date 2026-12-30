import React from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PagedDocument, PagedDocumentProps } from '../../src/components/PagedDocument';
import { PAGE_BREAK_ATTRIBUTE } from '../../src/core/PageBreaks';
import { getPageBoundary, resolvePageGeometry } from '../../src/core/PageFlow';

const letter = resolvePageGeometry();
const LINE = 24;

/** A page break as a host renders it: a plain block holding a full-width flex label. */
function pageBreak(outer = '', label = 'width:100%'): string {
  return (
    `<div ${PAGE_BREAK_ATTRIBUTE} contenteditable="false" style="${outer}">` +
    '<div class="label" style="display:flex;box-sizing:border-box;margin:16px 0;height:33px;' +
    `${label}">PAGE BREAK</div></div>`
  );
}
const BREAK = pageBreak();
const AFTER = '<p class="after">after</p>';
/** Lines of 24px with 8px between them, so 27 of them fill a page. */
const lines = (count: number) => '<p class="line">line</p>'.repeat(count);

const mounted: { host: HTMLElement; root: Root }[] = [];

/** Mounts markup the test then edits directly, as an editor would, without React's help. */
function mount(
  html: string,
  props: Partial<PagedDocumentProps> = {},
  editable: boolean | null = true
) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  mounted.push({ host, root });
  const markup = { __html: html };
  const render = (next: Partial<PagedDocumentProps>) =>
    root.render(
      <PagedDocument {...next}>
        <div>
          <style>{'.editor p{margin:0 0 8px}'}</style>
          <div
            className="editor"
            contentEditable={editable ?? undefined}
            suppressContentEditableWarning
            style={{ font: `16px/${LINE}px Arial, sans-serif` }}
            dangerouslySetInnerHTML={markup}
          />
        </div>
      </PagedDocument>
    );
  render(props);
  return { host, render };
}

afterEach(() => {
  for (const { host, root } of mounted.splice(0)) {
    root.unmount();
    host.remove();
  }
});

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** Resolves with the number of frames taken once sheets, rules and height stop changing. */
async function settle(maxFrames = 120): Promise<number> {
  let last = '';
  let stable = 0;
  for (let frame = 1; frame <= maxFrames; frame++) {
    await nextFrame();
    const state = Array.from(document.querySelectorAll('.PagedDocument'), (doc) => {
      const flow = doc.querySelector<HTMLElement>('.PagedDocumentContent')!;
      const styles = Array.from(doc.querySelectorAll('style'), (el) => el.textContent).join('');
      return `${doc.querySelectorAll('.PagedSheet').length}|${flow.offsetHeight}|${styles}`;
    }).join('\n');
    stable = state === last ? stable + 1 : 0;
    last = state;
    if (stable === 6) return frame - 6;
  }
  throw new Error(`Layout did not settle within ${maxFrames} frames`);
}

const sheets = (host: Element = document.body) => host.querySelectorAll('.PagedSheet').length;

/** Top of an element's content, measured from the top of the first printable area. */
function contentTop(element: Element, scale = 1): number {
  const rail = element.closest('.PagedDocument')!.querySelector('.PageBreakRail')!;
  const range = document.createRange();
  range.selectNodeContents(element);
  return (range.getBoundingClientRect().top - rail.getBoundingClientRect().top) / scale;
}

const all = (selector: string) => Array.from(document.querySelectorAll(selector));

/** Asserts that an element's text is the first line of a page. */
function expectAtPageTop(element: Element, page: number, scale = 1): void {
  const relative = contentTop(element, scale) - (page - 1) * letter.period;
  // Text sits a few pixels into its line box.
  expect(relative).toBeGreaterThanOrEqual(-0.5);
  expect(relative).toBeLessThan(8);
}

describe('forced page breaks', () => {
  it('starts the text after a break at the top of the next page', async () => {
    mount(lines(8) + BREAK + AFTER + lines(3));
    await settle();
    expect(sheets()).toBe(2);
    expectAtPageTop(all('.after')[0], 2);
    expect(contentTop(all('.label')[0])).toBeLessThan(getPageBoundary(1, letter));
  });

  it('leaves blank pages between consecutive breaks', async () => {
    mount(lines(8) + BREAK + BREAK + BREAK + AFTER);
    await settle();
    expect(sheets()).toBe(4);
    expectAtPageTop(all('.after')[0], 4);
    expectAtPageTop(all('.label')[1], 2);
    expectAtPageTop(all('.label')[2], 3);
  });

  it('gives text between two breaks a page of its own', async () => {
    mount(lines(8) + BREAK + AFTER + BREAK + AFTER);
    await settle();
    expect(sheets()).toBe(3);
    expectAtPageTop(all('.after')[0], 2);
    expectAtPageTop(all('.after')[1], 3);
  });

  it('adds an empty page for a break at the end of the document', async () => {
    mount(lines(8) + BREAK);
    await settle();
    expect(sheets()).toBe(2);
  });

  it('leaves the first page blank for a break at the start of the document', async () => {
    mount(BREAK + AFTER);
    await settle();
    expect(sheets()).toBe(2);
    expectAtPageTop(all('.after')[0], 2);
  });

  it.each([26, 27])('adds no blank page for a break after %i lines on a full page', async (n) => {
    mount(lines(n) + BREAK + AFTER);
    await settle();
    expect(sheets()).toBe(2);
    expectAtPageTop(all('.label')[0], 2);
    expect(contentTop(all('.after')[0])).toBeGreaterThan(contentTop(all('.label')[0]));
  });

  it.each([
    ['a table', '<table class="after" style="width:100%;height:300px"><tr><td>c</td></tr></table>'],
    [
      'an unbreakable block',
      '<div class="after" style="display:flow-root;width:100%;box-sizing:border-box;' +
        'height:800px">code</div>',
    ],
    ['an empty line', '<p class="after"><br></p>'],
    ['a quote', '<blockquote class="after" style="margin:0 0 10px 20px">quote</blockquote>'],
    ['a heading with a margin', '<h1 class="after" style="margin:32px 0;font:inherit">title</h1>'],
  ])('starts %s after a break at the top of the next page', async (_, html) => {
    mount(lines(8) + BREAK + html);
    await settle();
    expect(sheets()).toBe(2);
    expectAtPageTop(all('.after')[0], 2);
  });

  it('settles when the block after a break is taller than a page', async () => {
    mount(
      `${lines(8)}${BREAK}<table class="after" style="width:100%;height:2000px"><tr><td>c</td></tr>` +
        `</table>${lines(3)}`
    );
    await settle();
    expect(sheets()).toBeLessThanOrEqual(5);
    expectAtPageTop(all('.after')[0], 2);
  });

  it('is not confused by a top margin on the first block', async () => {
    mount(`<p style="margin-top:30px">first</p>${lines(8)}${BREAK}${AFTER}`);
    await settle();
    expect(sheets()).toBe(2);
    expectAtPageTop(all('.after')[0], 2);
  });

  it('never moves the text after a break while a line is added above it', async () => {
    mount((lines(5) + BREAK + AFTER).repeat(10));
    await settle();
    const before = all('.after').map((el) => contentTop(el));

    for (let edit = 0; edit < 3; edit++) {
      all('.line')[0].insertAdjacentHTML('beforebegin', '<p class="line">new</p>');
      for (let frame = 0; frame < 6; frame++) {
        await nextFrame();
        expect(all('.after').map((el) => contentTop(el))).toEqual(before);
      }
    }
  });

  it('strands no line when content above the first of two breaks is removed', async () => {
    mount(lines(8) + BREAK + AFTER + lines(3) + BREAK + AFTER);
    await settle();
    for (const line of all('.line').slice(0, 6)) line.remove();
    await settle();
    expect(sheets()).toBe(3);
    expectAtPageTop(all('.after')[0], 2);
    expectAtPageTop(all('.after')[1], 3);
  });

  it('follows a block above a break that changes height by itself', async () => {
    mount(
      `<div class="image" style="height:10px"></div>${lines(8)}${BREAK}${AFTER}${lines(3)}` +
        BREAK +
        AFTER
    );
    await settle();
    document.querySelector<HTMLElement>('.image')!.style.height = '400px';
    await settle();
    expect(sheets()).toBe(3);
    expectAtPageTop(all('.after')[0], 2);
    expectAtPageTop(all('.after')[1], 3);
  });

  it('follows breaks being inserted, marked and removed', async () => {
    mount(lines(8) + AFTER + lines(3) + BREAK + AFTER);
    await settle();
    expect(sheets()).toBe(2);

    const [first] = all('.after');
    first.insertAdjacentHTML('beforebegin', BREAK);
    await settle();
    expect(sheets()).toBe(3);
    expectAtPageTop(first, 2);

    const inserted = first.previousElementSibling!;
    inserted.removeAttribute(PAGE_BREAK_ATTRIBUTE);
    await settle();
    expect(sheets()).toBe(2);
    inserted.setAttribute(PAGE_BREAK_ATTRIBUTE, '');
    await settle();
    expect(sheets()).toBe(3);

    inserted.remove();
    await settle();
    expect(sheets()).toBe(2);
    expect(contentTop(first)).toBeLessThan(getPageBoundary(1, letter));

    all(`[${PAGE_BREAK_ATTRIBUTE}]`)[0].remove();
    await settle();
    expect(sheets()).toBe(1);
  });

  it('settles quickly with many breaks and stays settled', async () => {
    mount((lines(40) + BREAK + AFTER).repeat(30));
    expect(await settle()).toBeLessThan(60);
    // Two sheets for each long section, plus the page the last break starts.
    expect(sheets()).toBe(61);
    all('.after').forEach((el, index) => expectAtPageTop(el, 2 * index + 3));

    all('.line')[5].insertAdjacentHTML('afterend', BREAK);
    expect(await settle()).toBeLessThan(60);
    expect(sheets()).toBe(62);
  });

  it('is unaffected by re-renders', async () => {
    const { render } = mount(lines(8) + BREAK + AFTER);
    await settle();
    const html = document.body.innerHTML;
    for (let i = 0; i < 10; i++) render({ margins: { top: 96, bottom: 96, left: 96, right: 96 } });
    await settle();
    expect(document.body.innerHTML).toBe(html);
  });

  it.each([0.5, 1.37])('breaks identically at zoom %f', async (zoom) => {
    mount(lines(8) + BREAK + AFTER + lines(3) + BREAK + BREAK + AFTER, { zoom });
    await settle();
    expect(sheets()).toBe(4);
    expectAtPageTop(all('.after')[0], 2, zoom);
    expectAtPageTop(all('.after')[1], 4, zoom);
  });

  it('works in a read-only editor', async () => {
    mount(lines(8) + BREAK + AFTER, {}, false);
    await settle();
    expect(sheets()).toBe(2);
    expectAtPageTop(all('.after')[0], 2);
  });

  describe('nested breaks in a read-only editor', () => {
    const cell = `<table style="width:100%"><tr><td>${BREAK}</td><td>cell</td></tr></table>`;
    const caption = `<figure><figcaption>${BREAK}</figcaption></figure>`;
    const minHeights = () =>
      all(`[${PAGE_BREAK_ATTRIBUTE}]`).map((el) => parseFloat(getComputedStyle(el).minHeight) || 0);

    it.each([
      ['a table cell', cell],
      ['a caption', caption],
    ])('ignores a break inside %s', async (_, html) => {
      mount(lines(8) + html + AFTER, {}, false);
      await settle();
      expect(document.querySelector('.editor')!.getAttribute('contenteditable')).toBe('false');
      expect(sheets()).toBe(1);
      expect(minHeights()).toEqual([0]);
    });

    it.each([
      ['a table cell', cell],
      ['a caption', caption],
    ])('follows a top-level break after one inside %s', async (_, html) => {
      mount(lines(3) + html + lines(3) + BREAK + AFTER, {}, false);
      await settle();
      expect(sheets()).toBe(2);
      expect(minHeights()[0]).toBe(0);
      expect(minHeights()[1]).toBeGreaterThan(0);
      expectAtPageTop(all('.after')[0], 2);
    });

    it('needs a content selector when nothing around the breaks is marked', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        const html = lines(8) + BREAK + AFTER;
        const { render } = mount(html, {}, null);
        await settle();
        expect(document.querySelector('.editor')!.hasAttribute('contenteditable')).toBe(false);
        expect(sheets()).toBe(1);
        await new Promise((resolve) => setTimeout(resolve, 400));
        const messages = warn.mock.calls.map(([message]) => String(message));
        expect(messages.filter((m) => m.includes('contentSelector'))).toHaveLength(1);

        render({ contentSelector: '.editor' });
        await settle();
        expect(sheets()).toBe(2);
        expectAtPageTop(all('.after')[0], 2);
      } finally {
        warn.mockRestore();
      }
    });
  });

  it('keeps the breaks of two documents apart', async () => {
    const first = mount(lines(2) + BREAK + AFTER);
    const second = mount(lines(20) + BREAK + AFTER);
    await settle();
    for (const { host } of [first, second]) {
      expect(sheets(host)).toBe(2);
      expectAtPageTop(host.querySelector('.after')!, 2);
    }
  });

  it('writes nothing to the editor', async () => {
    const html = lines(8) + BREAK + AFTER + BREAK;
    mount(html);
    await settle();
    const editor = document.querySelector('.editor')!;
    const parsed = document.createElement('div');
    parsed.innerHTML = html;
    expect(editor.innerHTML).toBe(parsed.innerHTML);
  });

  it('warns once about breaks that cannot end their page', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const warnings = () =>
      warn.mock.calls.map(([message]) => String(message)).filter((m) => m.includes('A page break'));
    const settled = async () => {
      await settle();
      await new Promise((resolve) => setTimeout(resolve, 400));
    };
    try {
      mount(lines(8) + BREAK + AFTER);
      await settled();
      expect(warnings()).toEqual([]);

      mount(
        `<blockquote>${BREAK}</blockquote>${lines(3)}` +
          pageBreak('display:flow-root;width:100%') +
          AFTER
      );
      await settled();
      all('.line')[0].insertAdjacentHTML('beforebegin', '<p>new</p>');
      await settled();
      expect(warnings()).toHaveLength(2);
      expect(warnings()[0]).toContain('not a direct child');
      expect(warnings()[1]).toContain('not a plain block');
    } finally {
      warn.mockRestore();
    }
  });
});
