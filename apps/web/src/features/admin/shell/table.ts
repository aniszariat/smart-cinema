/**
 * Data tables of the back office (the approved D3 tables): hairlines between rows, a quiet header,
 * figures aligned to the end in tabular digits. Wrap a table in `tableScrollClass` so a narrow
 * screen scrolls the table, never the page. Each cell takes one alignment: `text-start` and
 * `text-end` on the same cell would clash.
 */
// Positioned, so visually hidden text in a scrolled-away column stays inside it too.
export const tableScrollClass = 'relative overflow-x-auto';
export const tableClass =
  'w-full border-separate border-spacing-0 text-small [&_tbody_tr:last-child>*]:border-b-0';

const cell = 'border-b border-border px-4 py-3 align-middle';
const head = `${cell} text-caption font-medium text-muted`;
const foot = 'border-t border-border px-4 py-3 align-middle font-semibold';
const figure = 'text-end tabular-nums';

export const headCellClass = `${head} text-start`;
export const cellClass = `${cell} text-start`;
export const footCellClass = `${foot} text-start`;
/** Cells of a figure column. */
export const numberHeadClass = `${head} ${figure}`;
export const numberCellClass = `${cell} ${figure}`;
export const numberFootClass = `${foot} ${figure}`;
