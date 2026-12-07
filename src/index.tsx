'use client';

import {
  ReloadOutlined,
  SearchOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { hashKey, useQuery } from '@tanstack/react-query';
import type { QueryKey, UseQueryOptions } from '@tanstack/react-query';
import { Alert, Button, Flex, Form, Table } from 'antd';
import type { TableColumnType, TableProps } from 'antd';
import {
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useState,
} from 'react';
import type { ForwardedRef, ReactNode, RefAttributes } from 'react';

type FiltersObject = Record<string, unknown>;
type TableChange<Row extends object> = NonNullable<TableProps<Row>['onChange']>;
type ColumnFilters = Parameters<TableChange<object>>[1];
type Pagination = Exclude<TableProps<object>['pagination'], false | undefined>;

export type QueryTableSort = {
  field: string;
  order: 'ascend' | 'descend';
};

export type QueryTableParams<Filters extends object = FiltersObject> = {
  current: number;
  pageSize: number;
  filters: Partial<Filters>;
  sort: readonly QueryTableSort[];
  columnFilters: ColumnFilters;
};

export type QueryTablePage<Row> = { rows: readonly Row[]; total: number };
export type QueryTableResult<Row> = QueryTablePage<Row> | readonly Row[];

export type QueryTableHandle<Filters extends object = FiltersObject> = {
  search: (filters: Partial<Filters>) => void;
  reset: () => void;
  refresh: () => Promise<void>;
};

export type QueryTableContext<Filters extends object = FiltersObject> =
  QueryTableHandle<Filters> & {
    fetching: boolean;
    error: unknown;
    total: number | undefined;
  };

export type QueryTableLayout<Filters extends object = FiltersObject> =
  QueryTableContext<Filters> & {
    searchForm: ReactNode;
    toolbar: ReactNode;
    errorView: ReactNode;
    table: ReactNode;
  };

export type QueryTableProps<
  Row extends object,
  Filters extends object = FiltersObject,
> = Omit<TableProps<Row>, 'dataSource' | 'pagination'> & {
  queryKey: QueryKey;
  request: (
    params: QueryTableParams<Filters>,
    signal: AbortSignal,
  ) => Promise<QueryTableResult<Row>>;
  pagination?:
    | false
    | Omit<Pagination, 'current' | 'defaultCurrent' | 'pageSize' | 'total'>;
  initialFilters?: Partial<Filters>;
  search?: {
    fields: ReactNode;
    initialValues?: FiltersObject;
    mapValues?: (values: FiltersObject) => Partial<Filters>;
  };
  queryOptions?: Pick<
    UseQueryOptions<QueryTablePage<Row>>,
    | 'enabled'
    | 'retry'
    | 'staleTime'
    | 'gcTime'
    | 'refetchOnMount'
    | 'refetchOnWindowFocus'
    | 'refetchOnReconnect'
    | 'refetchInterval'
  >;
  labels?: Partial<Record<'search' | 'reset' | 'error' | 'retry', ReactNode>>;
  toolbar?: ReactNode | ((context: QueryTableContext<Filters>) => ReactNode);
  renderError?: (error: unknown, retry: () => Promise<void>) => ReactNode;
  renderLayout?: (layout: QueryTableLayout<Filters>) => ReactNode;
};

function sortPriority<Row extends object>(column?: TableColumnType<Row>) {
  return typeof column?.sorter === 'object' ? column.sorter.multiple || 0 : 0;
}

function getSort<Row extends object>(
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

function getInitialColumnState<Row extends object>(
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

function normalizeResult<Row>(
  result: QueryTableResult<Row>,
): QueryTablePage<Row> {
  return 'rows' in result ? result : { rows: result, total: result.length };
}

function QueryTableView<Row extends object, Filters extends object>({
  queryKey,
  request,
  pagination,
  initialFilters,
  search: searchConfig,
  queryOptions,
  labels,
  toolbar,
  renderError,
  renderLayout,
  loading,
  onChange,
  rowKey = 'id',
  scroll = { x: 'max-content' },
  handle,
  ...tableProps
}: QueryTableProps<Row, Filters> & {
  handle: ForwardedRef<QueryTableHandle<Filters>>;
}) {
  const [form] = Form.useForm<FiltersObject>();
  const formName = useId();
  const [defaults] = useState(() => {
    const values = searchConfig?.initialValues ?? initialFilters ?? {};
    const filters =
      initialFilters ??
      (searchConfig?.initialValues && searchConfig.mapValues?.(values)) ??
      (values as Partial<Filters>);
    return { values, filters };
  });
  const [params, setParams] = useState<QueryTableParams<Filters>>(() => ({
    current: 1,
    pageSize: (pagination && pagination.defaultPageSize) || 10,
    filters: defaults.filters,
    ...getInitialColumnState<Row>(tableProps.columns),
  }));
  const paginated = pagination !== false;
  const requestScope = hashKey([
    queryKey,
    paginated,
    params.pageSize,
    params.filters,
    params.sort,
    params.columnFilters,
  ]);

  const result = useQuery({
    retry: false,
    refetchOnWindowFocus: false,
    ...queryOptions,
    queryKey: [...queryKey, 'QueryTable', requestScope, params.current],
    queryFn: async ({ signal }) =>
      normalizeResult(await request(params, signal)),
    // Keep the page controls stable while a different page of this same result loads.
    placeholderData: (previous, query) =>
      paginated && query?.queryKey.at(-2) === requestScope && previous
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

  function reset() {
    if (searchConfig) form.resetFields();
    search(defaults.filters);
  }

  useImperativeHandle(handle, () => ({ search, reset, refresh }));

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
    } else if (extra.action === 'sort') {
      setParams((previous) => ({
        ...previous,
        current: 1,
        sort: getSort<Row>(sorter),
      }));
    } else if (extra.action === 'filter') {
      setParams((previous) => ({
        ...previous,
        current: 1,
        columnFilters: filters,
      }));
    }
    onChange?.(page, filters, sorter, extra);
  };

  const context = {
    search,
    reset,
    refresh,
    fetching: result.isFetching,
    error: result.error,
    total: result.data?.total,
  };
  const searchForm = searchConfig && (
    <Form
      name={formName}
      form={form}
      layout="vertical"
      initialValues={defaults.values}
      onFinish={(values) =>
        search(searchConfig.mapValues?.(values) ?? (values as Partial<Filters>))
      }
    >
      <Flex gap="middle" align="end" wrap>
        {searchConfig.fields}
        <Form.Item>
          <Flex gap="small">
            <Button
              type="primary"
              htmlType="submit"
              icon={<SearchOutlined aria-hidden />}
            >
              {labels?.search ?? '查询'}
            </Button>
            <Button onClick={reset} icon={<UndoOutlined aria-hidden />}>
              {labels?.reset ?? '重置'}
            </Button>
          </Flex>
        </Form.Item>
      </Flex>
    </Form>
  );
  const toolbarView =
    typeof toolbar === 'function' ? toolbar(context) : toolbar;
  const errorView =
    result.isError &&
    (renderError ? (
      renderError(result.error, refresh)
    ) : (
      <Alert
        type="error"
        showIcon
        title={labels?.error ?? '加载失败，请重试'}
        action={
          <Button onClick={refresh} icon={<ReloadOutlined aria-hidden />}>
            {labels?.retry ?? '重试'}
          </Button>
        }
      />
    ));
  const table = (
    <div aria-busy={result.isFetching}>
      <Table<Row>
        {...tableProps}
        rowKey={rowKey}
        scroll={scroll}
        dataSource={result.data?.rows ?? []}
        loading={
          result.isFetching
            ? typeof loading === 'object'
              ? { ...loading, spinning: true }
              : true
            : loading
        }
        onChange={change}
        pagination={
          paginated
            ? {
                ...pagination,
                current: params.current,
                pageSize: params.pageSize,
                total: result.data?.total ?? 0,
              }
            : false
        }
      />
    </div>
  );

  if (renderLayout) {
    return renderLayout({
      ...context,
      searchForm,
      toolbar: toolbarView,
      errorView,
      table,
    });
  }

  return (
    <Flex vertical gap="middle">
      {searchForm}
      {toolbarView}
      {errorView}
      {table}
    </Flex>
  );
}

export const QueryTable = forwardRef(function QueryTable<
  Row extends object,
  Filters extends object,
>(
  props: QueryTableProps<Row, Filters>,
  ref: ForwardedRef<QueryTableHandle<Filters>>,
) {
  return (
    <QueryTableView
      key={hashKey([props.queryKey, props.pagination !== false])}
      {...props}
      handle={ref}
    />
  );
}) as <Row extends object, Filters extends object = FiltersObject>(
  props: QueryTableProps<Row, Filters> &
    RefAttributes<QueryTableHandle<Filters>>,
) => ReactNode;
