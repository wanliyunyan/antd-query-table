import { hashKey, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import type {
  QueryTablePage,
  QueryTableParams,
  QueryTableProps,
  QueryTableResult,
  TableChange,
} from '../types.js';
import { getColumnState, getSort } from '../utils/columns.js';

type UseQueryTableOptions<Row extends object, Filters extends object> = Pick<
  QueryTableProps<Row, Filters>,
  | 'columns'
  | 'queryKey'
  | 'request'
  | 'pagination'
  | 'initialFilters'
  | 'queryOptions'
  | 'onChange'
> & { readInitialFilters?: () => Partial<Filters> };

function normalizeResult<Row>(
  result: QueryTableResult<Row>,
): QueryTablePage<Row> {
  return 'rows' in result ? result : { rows: result, total: result.length };
}

export function useQueryTable<Row extends object, Filters extends object>({
  columns,
  queryKey,
  request,
  pagination,
  initialFilters,
  readInitialFilters,
  queryOptions,
  onChange,
}: UseQueryTableOptions<Row, Filters>) {
  const columnState = useMemo(() => getColumnState<Row>(columns), [columns]);
  const initialParams = (
    filters = initialFilters ?? {},
  ): QueryTableParams<Filters> => ({
    current: 1,
    pageSize: (pagination && pagination.defaultPageSize) || 10,
    filters,
    sort: columnState.sort,
    columnFilters: columnState.columnFilters,
  });
  let [params, setParams] = useState(() => initialParams());
  const [filtersReady, setFiltersReady] = useState(() => !readInitialFilters);
  useEffect(() => {
    if (filtersReady || !readInitialFilters) return;
    const filters = readInitialFilters();
    setParams((previous) => ({ ...previous, filters }));
    setFiltersReady(true);
  }, [filtersReady, readInitialFilters]);

  const { hasControlledSort, hasControlledFilters } = columnState;
  const sort = hasControlledSort ? columnState.sort : params.sort;
  const columnFilters = hasControlledFilters ? columnState.columnFilters : params.columnFilters;
  if ((hasControlledSort || hasControlledFilters) &&
      hashKey([sort, columnFilters]) !== hashKey([params.sort, params.columnFilters])) {
    // Apply controlled values before querying so the new conditions start on page one.
    params = { ...params, current: 1, sort, columnFilters };
    setParams(params);
  }
  const paginated = pagination !== false;
  const { current, ...criteria } = params;
  const resultKey = [...queryKey, 'QueryTable', { ...criteria, paginated }];

  const result = useQuery({
    ...queryOptions,
    ...(readInitialFilters && !filtersReady && { enabled: false }),
    queryKey: [...resultKey, current],
    queryFn: async ({ signal }) =>
      normalizeResult(await request(params, signal)),
    // Keep the page controls stable while a different page of this same result loads.
    placeholderData: (previous, previousQuery) =>
      paginated &&
      previous &&
      previousQuery &&
      hashKey(previousQuery.queryKey.slice(0, -1)) === hashKey(resultKey)
        ? { rows: [], total: previous.total }
        : undefined,
  });

  useEffect(() => {
    if (
      !paginated ||
      !result.data ||
      result.isPlaceholderData ||
      result.isFetching
    )
      return;
    const lastPage = Math.max(
      1,
      Math.ceil(result.data.total / params.pageSize),
    );
    if (params.current > lastPage) {
      setParams((previous) =>
        previous === params ? { ...previous, current: lastPage } : previous,
      );
    }
  }, [
    paginated,
    params,
    result.data,
    result.isFetching,
    result.isPlaceholderData,
  ]);

  async function refresh() {
    await result.refetch();
  }

  function search(filters: Partial<Filters>) {
    if (
      params.current === 1 &&
      hashKey([filters]) === hashKey([params.filters])
    ) {
      if (result.isEnabled) void result.refetch({ cancelRefetch: false });
      return;
    }
    setParams((previous) => ({ ...previous, current: 1, filters }));
  }

  function resetQuery(filters: Partial<Filters>) {
    setParams(initialParams(filters));
  }

  const change: TableChange<Row> = (page, filters, sorter, extra) => {
    if (extra.action === 'paginate' && paginated) {
      setParams((previous) => {
        const pageSize = page.pageSize ?? previous.pageSize;
        return {
          ...previous,
          current: pageSize === previous.pageSize ? (page.current ?? 1) : 1,
          pageSize,
        };
      });
    } else if (extra.action === 'sort' && !hasControlledSort) {
      setParams((previous) => ({
        ...previous,
        current: 1,
        sort: getSort<Row>(sorter),
      }));
    } else if (extra.action === 'filter' && !hasControlledFilters) {
      setParams((previous) => ({
        ...previous,
        current: 1,
        columnFilters: filters,
      }));
    }
    onChange?.(page, filters, sorter, extra);
  };

  return { params, paginated, result, change, search, refresh, resetQuery };
}
