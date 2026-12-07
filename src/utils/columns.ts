import type { TableColumnType, TableProps } from 'antd';

import type {
  ColumnFilters,
  QueryTableColumn,
  QueryTableSort,
  TableChange,
} from '../types.js';

export function getVisibleColumns<Row extends object>(
  columns: QueryTableColumn<Row>[],
): QueryTableColumn<Row>[] {
  return columns.flatMap((column) => {
    if (column.hidden) return [];

    return [
      'children' in column
        ? { ...column, children: getVisibleColumns(column.children) }
        : column,
    ];
  });
}

function sortPriority<Row extends object>(column?: TableColumnType<Row>) {
  return typeof column?.sorter === 'object' ? column.sorter.multiple || 0 : 0;
}

export function getSort<Row extends object>(
  sorter: Parameters<TableChange<Row>>[2],
): QueryTableSort[] {
  return (Array.isArray(sorter) ? [...sorter] : [sorter])
    .sort((a, b) => sortPriority(b.column) - sortPriority(a.column))
    .flatMap(({ field, columnKey, order }) => {
      const key = columnKey ?? field;
      return key != null && order
        ? [{ field: Array.isArray(key) ? key.join('.') : String(key), order }]
        : [];
    });
}

export function getInitialColumnState<Row extends object>(
  columns: TableProps<Row>['columns'],
) {
  const sorters: Exclude<Parameters<TableChange<Row>>[2], object[]>[] = [];
  const filtersByColumn: [string, ColumnFilters[string]][] = [];
  function visit(items: NonNullable<TableProps<Row>['columns']>, path = '') {
    items.forEach((column, index) => {
      const position = path ? path + '-' + index : String(index);
      if ('children' in column) visit(column.children, position);
      const field = 'dataIndex' in column ? column.dataIndex : undefined;
      const key =
        column.key ?? (Array.isArray(field) ? field.join('.') : field);
      const order =
        column.sortOrder === undefined
          ? column.defaultSortOrder
          : column.sortOrder;
      if (key != null && order)
        sorters.push({ column, columnKey: String(key), order });
      const filters =
        column.filteredValue === undefined
          ? column.defaultFilteredValue
          : column.filteredValue;
      if (filters) filtersByColumn.push([String(key ?? position), filters]);
    });
  }
  visit(columns ?? []);
  return {
    sort: getSort<Row>(sorters),
    columnFilters: Object.fromEntries(filtersByColumn),
  };
}
