import { ReloadOutlined } from '@ant-design/icons';
import { hashKey } from '@tanstack/react-query';
import { Alert, Button, Flex, Form, Table } from 'antd';
import type { FormInstance } from 'antd';
import {
  forwardRef,
  useCallback,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ForwardedRef, ReactNode, RefAttributes } from 'react';

import { useQueryTable } from '../hooks/useQueryTable.js';
import type {
  FiltersObject,
  QueryTableContext,
  QueryTableHandle,
  QueryTableProps,
} from '../types.js';
import { getVisibleColumns } from '../utils/columns.js';
import { withLocalTimeColumns } from '../utils/localTime.js';
import { renderSearchFields, SearchForm } from './SearchForm.js';

function QueryTableView<Row extends object, Filters extends object>({
  columns,
  queryKey,
  request,
  pagination,
  initialFilters,
  search: searchOption,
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
  onFormMount,
  ...tableProps
}: QueryTableProps<Row, Filters> & {
  handle: ForwardedRef<QueryTableHandle<Filters>>;
  onFormMount: (form: FormInstance<FiltersObject>) => void;
}) {
  const [internalForm] = Form.useForm<FiltersObject>();
  const mountedForm = useRef<FormInstance<FiltersObject>>(null);
  const [tableVersion, setTableVersion] = useState(0);
  const formName = useId();
  // Ant Design can include hidden columns in filter events.
  const displayColumns = useMemo(
    () => columns && withLocalTimeColumns(getVisibleColumns(columns)),
    [columns],
  );
  const searchConfig =
    typeof searchOption === 'object' ? searchOption : undefined;
  const form = searchConfig?.form ?? internalForm;
  const generatedFields =
    searchOption && searchConfig?.fields === undefined
      ? renderSearchFields<Row>(columns ?? [])
      : [];
  const searchFields =
    searchConfig?.fields === undefined ? generatedFields : searchConfig.fields;
  const showSearch = Boolean(
    searchOption &&
    (searchConfig?.fields !== undefined || generatedFields.length),
  );

  const [defaults] = useState(() => {
    const values = searchConfig?.initialValues ?? initialFilters ?? {};
    const filters =
      initialFilters ??
      (searchConfig?.initialValues && searchConfig.mapValues?.(values)) ??
      (values as Partial<Filters>);
    return { values, filters, explicitFilters: initialFilters };
  });

  function mapFilters(values: FiltersObject): Partial<Filters> {
    return searchConfig?.mapValues?.(values) ?? (values as Partial<Filters>);
  }

  function readDefaultFilters() {
    return (
      defaults.explicitFilters ??
      (mountedForm.current ? mapFilters(form.getFieldsValue(true)) : defaults.filters)
    );
  }

  const { params, paginated, result, change, search, refresh, resetQuery } =
    useQueryTable<Row, Filters>({
      columns: displayColumns,
      queryKey,
      request,
      pagination,
      initialFilters: defaults.filters,
      readInitialFilters:
        showSearch && defaults.explicitFilters === undefined ? readDefaultFilters : undefined,
      queryOptions,
      onChange,
    });

  function resetTable() {
    if (mountedForm.current) form.resetFields();
    resetQuery(readDefaultFilters());
    // Reapply Ant Design's default sort and filter state to uncontrolled columns.
    setTableVersion((version) => version + 1);
  }

  function reset() {
    if (searchConfig?.resetTable) {
      resetTable();
      return;
    }
    if (mountedForm.current) form.resetFields();
    search(readDefaultFilters());
  }

  useImperativeHandle(handle, () => ({ search, reset, resetTable, refresh }));

  const context = {
    params: params as QueryTableContext<Filters>['params'],
    search,
    reset,
    resetTable,
    refresh,
    fetching: result.isFetching,
    error: result.error,
    total: result.data?.total,
  };
  const searchForm = showSearch && (
    <SearchForm
      name={formName}
      form={form}
      formRef={mountedForm}
      onFormMount={onFormMount}
      initialValues={defaults.values}
      fields={searchFields}
      labels={labels}
      onFinish={(values) => search(mapFilters(values))}
      reset={reset}
    />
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
  const isTableLoading =
    result.isFetching && (result.isPending || result.isPlaceholderData);
  const table = (
    <div aria-busy={isTableLoading}>
      <Table<Row>
        key={tableVersion}
        {...tableProps}
        columns={displayColumns}
        rowKey={rowKey}
        scroll={scroll}
        dataSource={result.data?.rows ?? []}
        loading={
          isTableLoading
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
  const scope = hashKey([props.queryKey, props.pagination !== false]);
  const lastSearch = useRef<{ scope: string; form: FormInstance<FiltersObject> } | null>(null);
  const onFormMount = useCallback(
    (form: FormInstance<FiltersObject>) => {
      const previous = lastSearch.current;
      if (previous?.form === form && previous.scope !== scope) form.resetFields();
      lastSearch.current = { scope, form };
    },
    [scope],
  );

  return (
    <QueryTableView
      key={scope}
      {...props}
      handle={ref}
      onFormMount={onFormMount}
    />
  );
}) as <Row extends object, Filters extends object = FiltersObject>(
  props: QueryTableProps<Row, Filters> &
    RefAttributes<QueryTableHandle<Filters>>,
) => ReactNode;
