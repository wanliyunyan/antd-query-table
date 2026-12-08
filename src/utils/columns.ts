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

export function getColumnState<Row extends object>(
  columns: TableProps<Row>['columns'],
) {
  const sorters: Exclude<Parameters<TableChange<Row>>[2], object[]>[] = [];
  const filtersByColumn: [string, ColumnFilters[string]][] = [];
  const controlledFilters: [string, ColumnFilters[string]][] = [];
  let hasControlledSort = false;
  function visit(items: NonNullable<TableProps<Row>['columns']>, path = '') {
    items.forEach((column, index) => {
      const position = path ? path + '-' + index : String(index);
      const field = 'dataIndex' in column ? column.dataIndex : undefined;
      const key = String(
        column.key ?? (Array.isArray(field) ? field.join('.') : field) ?? position,
      );
      const controlsSort = 'sortOrder' in column;
      if (column.sorter || ('children' in column && controlsSort)) {
        hasControlledSort ||= controlsSort;
        const order = controlsSort ? column.sortOrder : column.defaultSortOrder;
        if (order) sorters.push({ column, columnKey: key, order });
      }
      if (column.filters || column.filterDropdown !== undefined || 'onFilter' in column) {
        if (column.filteredValue !== undefined) {
          controlledFilters.push([key, column.filteredValue]);
        } else if (column.defaultFilteredValue) {
          filtersByColumn.push([key, column.defaultFilteredValue]);
        }
      }
      if ('children' in column) visit(column.children, position);
    });
  }
  visit(columns ?? []);
  const activeSorters = hasControlledSort
    ? sorters.filter(({ column }) => column && 'sortOrder' in column)
    : sorters;
  const firstSingleSort = activeSorters.findIndex(
    ({ column }) => typeof column?.sorter !== 'object' || typeof column.sorter.multiple !== 'number',
  );
  const sortersToApply = firstSingleSort < 0
    ? activeSorters
    : activeSorters.slice(0, Math.max(1, firstSingleSort));
  const hasControlledFilters = controlledFilters.length > 0;
  return {
    sort: getSort<Row>(sortersToApply),
    columnFilters: Object.fromEntries(hasControlledFilters ? controlledFilters : filtersByColumn),
    hasControlledSort,
    hasControlledFilters,
  };
}
