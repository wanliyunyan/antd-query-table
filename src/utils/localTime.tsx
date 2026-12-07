import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';

import type { QueryTableColumn } from '../types.js';

dayjs.extend(utc);

function renderLocalTime(value: unknown) {
  if (typeof value !== 'string')
    return typeof value === 'number' ? value : null;

  const iso = value.toUpperCase().replace(' ', 'T');
  if (!iso.includes('T')) return value;
  // An explicit zone keeps Day.js on its ISO parser, which rejects invalid times.
  const timestamp = iso.replace(/(?:Z|[+-]\d{2}:\d{2})?$/, (zone) => zone || 'Z');
  const instant = dayjs.utc(timestamp);
  if (!instant.isValid()) return value;
  return (
    <time dateTime={instant.toISOString()}>
      {instant.local().format('YYYY-MM-DD HH:mm:ss')}
    </time>
  );
}

export function withLocalTimeColumns<Row extends object>(
  columns: QueryTableColumn<Row>[],
): QueryTableColumn<Row>[] {
  return columns.map((column) => {
    if ('children' in column) {
      return { ...column, children: withLocalTimeColumns(column.children) };
    }
    return column.localTime && !column.render
      ? { ...column, render: renderLocalTime }
      : column;
  });
}
