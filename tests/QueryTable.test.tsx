import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { Form, Input } from 'antd';
import { createRef } from 'react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';

import { QueryTable } from '../src/index.js';
import type {
  QueryTableHandle,
  QueryTableParams,
  QueryTableProps,
  QueryTableResult,
} from '../src/index.js';

type Row = { id: number; name: string };
type Filters = { term?: string; active?: boolean; count?: number };

beforeAll(() => {
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const getComputedStyle = window.getComputedStyle;
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element) =>
    getComputedStyle(element),
  );
});

afterEach(cleanup);

function setup(props: Partial<QueryTableProps<Row, Filters>> = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const ref = createRef<QueryTableHandle<Filters>>();
  const request = vi.fn(async ({ current }: QueryTableParams<Filters>) => ({
    rows: [{ id: current, name: `Row ${current}` }],
    total: 30,
  }));
  const renderTable = (overrides: Partial<QueryTableProps<Row, Filters>>) => (
    <QueryClientProvider client={client}>
      <QueryTable<Row, Filters>
        queryKey={['test']}
        request={request}
        columns={[{ title: 'Name', dataIndex: 'name', sorter: true }]}
        labels={{ search: 'Search', reset: 'Reset', retry: 'Retry' }}
        {...props}
        {...overrides}
        ref={ref}
      />
    </QueryClientProvider>
  );
  const view = render(renderTable({}));
  return {
    client,
    ref,
    request,
    rerender: (overrides: Partial<QueryTableProps<Row, Filters>>) =>
      view.rerender(renderTable(overrides)),
  };
}

it('submits typed search values from page one, repeats identical search, and resets to defaults', async () => {
  const { request } = setup({
    initialFilters: { term: 'initial' },
    search: {
      fields: (
        <Form.Item name="term" label="Term">
          <Input />
        </Form.Item>
      ),
      mapValues: (values) => ({
        term: typeof values.term === 'string' ? values.term.trim() : undefined,
        active: false,
        count: 0,
      }),
    },
  });

  await screen.findByText('Row 1');
  expect(request.mock.lastCall?.[0].filters).toEqual({ term: 'initial' });
  fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
  await screen.findByText('Row 2');
  fireEvent.change(screen.getByLabelText('Term'), {
    target: { value: ' laptop ' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
  await waitFor(() =>
    expect(request.mock.lastCall?.[0]).toMatchObject({
      current: 1,
      filters: { term: 'laptop', active: false, count: 0 },
    }),
  );
  const count = request.mock.calls.length;
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(count + 1));
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
  await waitFor(() =>
    expect(request.mock.lastCall?.[0].filters).toEqual({ term: 'initial' }),
  );
  expect((screen.getByLabelText('Term') as HTMLInputElement).value).toBe(
    'initial',
  );
}, 10_000);

it('validates and maps values submitted through a caller-owned search form', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  const request = vi.fn(async (_params: QueryTableParams<Filters>) => ({
    rows: [{ id: 1, name: 'Row 1' }],
    total: 1,
  }));

  function Page() {
    const [form] = Form.useForm<{ term: string }>();
    return (
      <>
        <button onClick={() => { form.setFieldValue('term', 'x'); form.submit(); }}>Invalid</button>
        <button onClick={() => { form.setFieldValue('term', ' target '); form.submit(); }}>Apply</button>
        <QueryTable<Row, Filters>
          queryKey={['external-form']}
          request={request}
          columns={[{ title: 'Name', dataIndex: 'name' }]}
          search={{
            form,
            fields: (
              <Form.Item name="term" label="Term" rules={[{ min: 2, message: 'Too short' }]}>
                <Input />
              </Form.Item>
            ),
            initialValues: { term: 'initial' },
            mapValues: ({ term }) => ({ term: typeof term === 'string' ? term.trim() : undefined }),
          }}
        />
      </>
    );
  }

  render(<QueryClientProvider client={client}><Page /></QueryClientProvider>);
  await screen.findByText('Row 1');
  fireEvent.click(screen.getByRole('button', { name: 'Invalid' }));
  await screen.findByText('Too short');
  expect(request).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
  await waitFor(() => expect(request.mock.lastCall?.[0].filters).toEqual({ term: 'target' }));
  expect((screen.getByLabelText('Term') as HTMLInputElement).value).toBe(' target ');
});

it('inherits the application retry policy and accepts a per-table override', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: 1, retryDelay: 0, gcTime: 0 } },
  });
  const request = vi.fn<QueryTableProps<Row, Filters>['request']>()
    .mockRejectedValueOnce(new Error('Try again'))
    .mockResolvedValueOnce({ rows: [{ id: 1, name: 'Retried row' }], total: 1 });
  const failingRequest = vi.fn(async () => { throw new Error('Stopped'); });

  render(
    <QueryClientProvider client={client}>
      <QueryTable<Row, Filters> queryKey={['default-retry']} request={request} columns={[{ title: 'Name', dataIndex: 'name' }]} />
      <QueryTable<Row, Filters> queryKey={['disabled-retry']} request={failingRequest} queryOptions={{ retry: false }} labels={{ error: 'No retry' }} />
    </QueryClientProvider>,
  );

  await screen.findByText('Retried row');
  await screen.findByText('No retry');
  expect(request).toHaveBeenCalledTimes(2);
  expect(failingRequest).toHaveBeenCalledTimes(1);
});

it('sends native sort order, returns to page one, and clears the server sort', async () => {
  const { request } = setup();
  await screen.findByText('Row 1');
  fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
  await screen.findByText('Row 2');
  const header = screen.getByRole('columnheader', { name: /Name/ });
  fireEvent.click(header);
  await waitFor(() =>
    expect(request.mock.lastCall?.[0]).toMatchObject({
      current: 1,
      sort: [{ field: 'name', order: 'ascend' }],
    }),
  );
  fireEvent.click(header);
  await waitFor(() =>
    expect(request.mock.lastCall?.[0].sort).toEqual([
      { field: 'name', order: 'descend' },
    ]),
  );
  fireEvent.click(header);
  await waitFor(() => expect(request.mock.lastCall?.[0].sort).toEqual([]));
});

it('clamps the current page after refresh when rows have been removed', async () => {
  let total = 30;
  const request = vi.fn(async ({ current }: QueryTableParams<Filters>) => ({
    rows:
      current === 3 && total === 12
        ? []
        : [{ id: current, name: `Row ${current}` }],
    total,
  }));
  const { ref } = setup({ request });
  await screen.findByText('Row 1');
  fireEvent.click(screen.getByRole('button', { name: 'Page 3' }));
  await screen.findByText('Row 3');
  total = 12;
  await act(async () => {
    await ref.current?.refresh();
  });
  await screen.findByText('Row 2');
  expect(request.mock.lastCall?.[0].current).toBe(2);
});

it('shows cached rows without blocking the table while refetching a visited page', async () => {
  const request = vi
    .fn<QueryTableProps<Row, Filters>['request']>()
    .mockResolvedValueOnce({ rows: [{ id: 1, name: 'Page one row' }], total: 30 })
    .mockResolvedValueOnce({ rows: [{ id: 2, name: 'Page two row' }], total: 30 })
    .mockImplementation(() => new Promise(() => {}));
  setup({
    request,
    queryOptions: { gcTime: Infinity },
    toolbar: ({ fetching }) => (
      <span role="status">{fetching ? 'Updating' : 'Ready'}</span>
    ),
  });

  await screen.findByText('Page one row');
  fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
  await screen.findByText('Page two row');
  fireEvent.click(screen.getByRole('button', { name: 'Page 1' }));

  const cachedRow = screen.getByText('Page one row');
  expect(request).toHaveBeenCalledTimes(3);
  expect(screen.getByRole('status').textContent).toBe('Updating');
  expect(cachedRow.closest('[aria-busy="true"]')).toBeNull();
});

it('keeps only the total while paging and drops it when the search scope changes', async () => {
  const request = vi
    .fn<QueryTableProps<Row, Filters>['request']>()
    .mockResolvedValueOnce({
      rows: [{ id: 1, name: 'Page one row' }],
      total: 30,
    })
    .mockImplementation(() => new Promise(() => {}));
  const { client, ref } = setup({ request, initialFilters: { term: 'initial' } });
  await screen.findByText('Page one row');

  expect(
    client.getQueriesData({
      queryKey: ['test', 'QueryTable', { filters: { term: 'initial' } }],
    }),
  ).toHaveLength(1);

  fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
  expect(request.mock.lastCall?.[0].current).toBe(2);
  expect(screen.getByRole('button', { name: 'Page 3' })).toBeDefined();
  expect(screen.queryByText('Page one row')).toBeNull();

  act(() => ref.current?.search({ term: 'new' }));
  expect(request.mock.lastCall?.[0]).toMatchObject({
    current: 1,
    filters: { term: 'new' },
  });
  expect(screen.queryByRole('button', { name: 'Page 3' })).toBeNull();
});

it('aborts superseded requests and displays only the latest result', async () => {
  let oldSignal: AbortSignal | undefined;
  let resolveOld: (data: QueryTableResult<Row>) => void = () => {};
  const request = (
    { filters }: QueryTableParams<Filters>,
    signal: AbortSignal,
  ) => {
    if (filters.term === 'new')
      return Promise.resolve([{ id: 2, name: 'New result' }]);
    oldSignal = signal;
    return new Promise<QueryTableResult<Row>>((resolve) => {
      resolveOld = resolve;
    });
  };
  const { ref } = setup({ request, pagination: false });
  act(() => ref.current?.search({ term: 'new' }));
  await screen.findByText('New result');
  expect(oldSignal?.aborted).toBe(true);
  await act(async () => resolveOld([{ id: 1, name: 'Old result' }]));
  expect(screen.queryByText('Old result')).toBeNull();
});

it('offers a retry after a failed request', async () => {
  const request = vi
    .fn<NonNullable<QueryTableProps<Row, Filters>['request']>>()
    .mockRejectedValueOnce(new Error('Backend offline'))
    .mockResolvedValueOnce({ rows: [{ id: 1, name: 'Recovered' }], total: 1 });
  setup({ request });
  fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
  await screen.findByText('Recovered');
  expect(screen.queryByText('Backend offline')).toBeNull();
});

it('refetches when the query key changes and isolates the old data', async () => {
  const { rerender } = setup({
    request: async () => [{ id: 1, name: 'Old account' }],
    pagination: false,
  });
  await screen.findByText('Old account');
  rerender({
    queryKey: ['other-account'],
    request: async () => [{ id: 2, name: 'New account' }],
  });
  expect(screen.queryByText('Old account')).toBeNull();
  await screen.findByText('New account');
});

it('uses mapped form defaults for initial requests and reset', async () => {
  const { request } = setup({
    search: {
      initialValues: { term: ' initial ' },
      fields: (
        <Form.Item name="term" label="Term">
          <Input />
        </Form.Item>
      ),
      mapValues: ({ term }) => ({
        term: typeof term === 'string' ? term.trim() : undefined,
      }),
    },
  });
  await screen.findByText('Row 1');
  expect(request.mock.lastCall?.[0].filters).toEqual({ term: 'initial' });
  fireEvent.change(screen.getByLabelText('Term'), {
    target: { value: 'other' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
  await waitFor(() =>
    expect(request.mock.lastCall?.[0].filters).toEqual({ term: 'other' }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
  await waitFor(() =>
    expect(request.mock.lastCall?.[0].filters).toEqual({ term: 'initial' }),
  );
  expect((screen.getByLabelText('Term') as HTMLInputElement).value).toBe(
    ' initial ',
  );
});

it('includes initial sort and filter settings from native columns', async () => {
  const { request } = setup({
    columns: [
      {
        title: 'Name',
        dataIndex: 'name',
        sorter: true,
        defaultSortOrder: 'descend',
        filters: [{ text: 'Row 1', value: 'Row 1' }],
        defaultFilteredValue: ['Row 1'],
      },
    ],
  });
  await screen.findByText('Row 1');
  expect(request.mock.lastCall?.[0]).toMatchObject({
    sort: [{ field: 'name', order: 'descend' }],
    columnFilters: { name: ['Row 1'] },
  });
});

it('keeps the request in sync with externally controlled sort and filter values', async () => {
  function columns(sortOrder: 'ascend' | 'descend', filteredValue: string[] | null) {
    return [{
      title: 'Name',
      dataIndex: 'name',
      sorter: true,
      sortOrder,
      filters: [{ text: 'First', value: 'first' }, { text: 'Second', value: 'second' }],
      filteredValue,
    }];
  }

  const { request, rerender } = setup({ columns: columns('ascend', ['first']) });
  await screen.findByText('Row 1');
  fireEvent.click(screen.getByRole('columnheader', { name: /Name/ }));
  expect(request).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
  await screen.findByText('Row 2');
  rerender({ columns: columns('descend', ['second']) });
  await screen.findByText('Row 1');
  expect(request).toHaveBeenCalledTimes(3);
  expect(request.mock.lastCall?.[0]).toMatchObject({
    current: 1,
    sort: [{ field: 'name', order: 'descend' }],
    columnFilters: { name: ['second'] },
  });
});

it('uses native Form.Item defaults for the first request and both kinds of reset', async () => {
  const { request, ref } = setup({
    search: {
      fields: (
        <Form.Item name="term" label="Term" initialValue=" initial ">
          <Input />
        </Form.Item>
      ),
      mapValues: ({ term }) => ({ term: typeof term === 'string' ? term.trim() : undefined }),
    },
  });
  await screen.findByText('Row 1');
  expect(request.mock.calls.map(([params]) => params.filters)).toEqual([{ term: 'initial' }]);

  for (const reset of [() => ref.current?.reset(), () => ref.current?.resetTable()]) {
    fireEvent.change(screen.getByLabelText('Term'), { target: { value: 'entered' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(request.mock.lastCall?.[0].filters).toEqual({ term: 'entered' }));
    act(reset);
    await waitFor(() => expect(request.mock.lastCall?.[0].filters).toEqual({ term: 'initial' }));
    expect((screen.getByLabelText('Term') as HTMLInputElement).value).toBe(' initial ');
  }
});

it('resets an external form when the query scope changes', async () => {
  const client = new QueryClient();
  const request = vi.fn(async ({ filters }: QueryTableParams<Filters>) => ({
    rows: [{ id: 1, name: filters.term ?? 'Missing' }],
    total: 1,
  }));

  function Page({ tenant }: { tenant: string }) {
    const [form] = Form.useForm<{ term: string }>();
    return (
      <QueryClientProvider client={client}>
        <QueryTable<Row, Filters>
          queryKey={['users', tenant]}
          request={request}
          columns={[{ title: 'Name', dataIndex: 'name' }]}
          search={{
            form,
            initialValues: { term: tenant },
            fields: <Form.Item name="term" label="Term"><Input /></Form.Item>,
          }}
        />
      </QueryClientProvider>
    );
  }

  const view = render(<Page tenant="Tenant A" />);
  await screen.findByRole('cell', { name: 'Tenant A' });
  fireEvent.change(screen.getByLabelText('Term'), { target: { value: 'Unsubmitted draft' } });
  view.rerender(<Page tenant="Tenant A" />);
  expect((screen.getByLabelText('Term') as HTMLInputElement).value).toBe('Unsubmitted draft');
  expect(request).toHaveBeenCalledTimes(1);

  view.rerender(<Page tenant="Tenant B" />);
  await screen.findByRole('cell', { name: 'Tenant B' });
  expect(request.mock.calls.map(([params]) => params.filters)).toEqual([
    { term: 'Tenant A' },
    { term: 'Tenant B' },
  ]);
  expect((screen.getByLabelText('Term') as HTMLInputElement).value).toBe('Tenant B');
});

it('shares the submitted request parameters with the toolbar and layout', async () => {
  const { request } = setup({
    search: {
      fields: <Form.Item name="term" label="Term"><Input /></Form.Item>,
    },
    toolbar: ({ params }) => <output data-testid="toolbar-params">{JSON.stringify(params)}</output>,
    renderLayout: ({ params, searchForm, toolbar, table }) => (
      <>
        {searchForm}{toolbar}{table}
        <output data-testid="layout-params">{JSON.stringify(params)}</output>
      </>
    ),
  });

  await screen.findByText('Row 1');
  const readParams = (area: string) =>
    JSON.parse(screen.getByTestId(area + '-params').textContent ?? 'null');
  fireEvent.change(screen.getByLabelText('Term'), { target: { value: 'draft' } });
  expect(readParams('toolbar')).toEqual(request.mock.lastCall?.[0]);
  expect(readParams('layout').filters).toEqual({});
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
  await waitFor(() => expect(request.mock.lastCall?.[0].filters).toEqual({ term: 'draft' }));
  expect(readParams('toolbar')).toEqual(request.mock.lastCall?.[0]);
  expect(readParams('layout')).toEqual(request.mock.lastCall?.[0]);
});

it('restores the initial request, cache key and native table controls when resetting the table', async () => {
  const { client, request } = setup({
    columns: [
      {
        title: 'Name',
        dataIndex: 'name',
        sorter: true,
        sortDirections: ['ascend', 'descend', 'ascend'],
        defaultSortOrder: 'descend',
        filters: [{ text: 'First', value: 'first' }, { text: 'Second', value: 'second' }],
        defaultFilteredValue: ['first'],
      },
    ],
    pagination: { defaultPageSize: 5 },
    queryOptions: { gcTime: Infinity, staleTime: Infinity },
    labels: { search: 'Search', reset: 'Reset search' },
    search: {
      resetTable: true,
      initialValues: { term: 'initial' },
      fields: <Form.Item name="term" label="Term"><Input /></Form.Item>,
    },
  });

  await screen.findByText('Row 1');
  const [initialKey] = client.getQueriesData({ queryKey: ['test'] })[0];
  const header = () => screen.getByRole('columnheader', { name: /Name/ });
  fireEvent.click(header());
  await waitFor(() => expect(request.mock.lastCall?.[0].sort[0]?.order).toBe('ascend'));
  fireEvent.click(screen.getByRole('button', { name: 'filter' }));
  fireEvent.click(await screen.findByText('Second'));
  fireEvent.click(screen.getByRole('button', { name: 'OK' }));
  await waitFor(() => expect(request.mock.lastCall?.[0].columnFilters).toEqual({ name: ['first', 'second'] }));
  fireEvent.change(screen.getByLabelText('Term'), { target: { value: 'draft' } });
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
  await waitFor(() => expect(request.mock.lastCall?.[0].filters).toEqual({ term: 'draft' }));
  await screen.findByText('Row 1');
  fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
  await screen.findByText('Row 2');

  const requestCount = request.mock.calls.length;
  fireEvent.click(screen.getByRole('button', { name: 'Reset search' }));
  await screen.findByText('Row 1');
  expect(request).toHaveBeenCalledTimes(requestCount);
  expect(client.getQueryCache().find({ queryKey: initialKey, exact: true })?.isActive()).toBe(true);
  expect(header().getAttribute('aria-sort')).toBe('descending');
  expect((screen.getByLabelText('Term') as HTMLInputElement).value).toBe('initial');
  fireEvent.click(screen.getByRole('button', { name: 'filter' }));
  const first = await screen.findByText('First');
  const second = screen.getByText('Second');
  expect(first.closest('li')?.querySelector('input')?.checked).toBe(true);
  expect(second.closest('li')?.querySelector('input')?.checked).toBe(false);
});

it('excludes hidden column filters from initial and subsequent requests', async () => {
  const { request } = setup({
    pagination: false,
    initialFilters: { active: true },
    columns: [
      {
        title: 'Name',
        dataIndex: 'name',
        filters: [
          { text: 'First', value: 'first' },
          { text: 'Second', value: 'second' },
        ],
        defaultFilteredValue: ['first'],
      },
      {
        title: 'Hidden',
        key: 'hidden',
        hidden: true,
        filters: [{ text: 'Internal', value: 'internal' }],
        defaultFilteredValue: ['internal'],
      },
      {
        title: 'Hidden group',
        hidden: true,
        children: [
          {
            title: 'Hidden child',
            key: 'child',
            filters: [{ text: 'Nested', value: 'nested' }],
            defaultFilteredValue: ['nested'],
          },
        ],
      },
    ],
  });

  await screen.findByText('Row 1');
  expect(request.mock.lastCall?.[0].columnFilters).toEqual({ name: ['first'] });
  expect(request.mock.lastCall?.[0].filters).toEqual({ active: true });

  fireEvent.click(screen.getByRole('button', { name: 'filter' }));
  fireEvent.click(await screen.findByText('Second'));
  fireEvent.click(screen.getByRole('button', { name: 'OK' }));

  await waitFor(() => {
    expect(request.mock.lastCall?.[0].columnFilters).toEqual({
      name: ['first', 'second'],
    });
  });
  expect(request.mock.lastCall?.[0].filters).toEqual({ active: true });
});

it('formats opted-in date-time columns locally while preserving raw and custom cells', async () => {
  setup({
    pagination: false,
    request: async () => [
      { id: 1, name: '2026-11-28T20:30:00.000Z' },
      { id: 2, name: '2026-11-29 04:30:00.1' },
      { id: 3, name: '2026-11-29' },
      { id: 4, name: '2026-11-29T04:30:00.1+08:00' },
      { id: 5, name: '2026-11-29 04:99:00' },
      { id: 6, name: '2026-11-29T04' },
    ],
    columns: [
      {
        title: 'Time',
        children: [{ title: 'Local', dataIndex: 'name', localTime: true }],
      },
      { title: 'Raw', dataIndex: 'name', key: 'raw' },
      {
        title: 'Custom',
        dataIndex: 'name',
        key: 'custom',
        localTime: true,
        render: (value: string) => `Custom ${value}`,
      },
    ],
  });

  const custom = await screen.findByText('Custom 2026-11-28T20:30:00.000Z');
  const firstTime = custom.closest('tr')?.querySelector('time');
  expect(firstTime?.dateTime).toBe('2026-11-28T20:30:00.000Z');
  expect(firstTime?.textContent).toMatch(
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/,
  );
  expect(
    screen.getByRole('cell', { name: '2026-11-28T20:30:00.000Z' }),
  ).toBeDefined();
  const legacy = screen.getByRole('cell', {
    name: 'Custom 2026-11-29 04:30:00.1',
  });
  expect(legacy.closest('tr')?.querySelector('time')?.dateTime).toBe(
    '2026-11-29T04:30:00.100Z',
  );
  expect(screen.getAllByRole('cell', { name: '2026-11-29' })).toHaveLength(2);
  const offset = screen.getByRole('cell', {
    name: '2026-11-29T04:30:00.1+08:00',
  });
  expect(offset.closest('tr')?.querySelector('time')?.dateTime).toBe(
    '2026-11-28T20:30:00.100Z',
  );
  expect(
    screen.getAllByRole('cell', { name: '2026-11-29 04:99:00' }),
  ).toHaveLength(2);
  expect(screen.getAllByRole('cell', { name: '2026-11-29T04' })).toHaveLength(2);
});

it('builds a search form from opted-in columns and submits their configured field names', async () => {
  const { request } = setup({
    columns: [
      {
        title: 'Name',
        dataIndex: 'name',
        search: true,
        searchField: 'term',
        searchLabel: 'Keyword',
      },
      {
        title: 'Details',
        children: [
          {
            title: 'Count',
            dataIndex: 'id',
            search: true,
            searchType: 'inputNumber',
            searchField: 'count',
          },
          { title: 'Ignored', key: 'ignored' },
        ],
      },
    ],
    search: true,
  });

  await screen.findByText('Row 1');
  fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
  await screen.findByText('Row 2');
  expect(screen.queryByLabelText('Ignored')).toBeNull();
  fireEvent.change(screen.getByRole('textbox', { name: 'Keyword' }), {
    target: { value: 'laptop' },
  });
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Count' }), {
    target: { value: '0' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
  await waitFor(() =>
    expect(request.mock.lastCall?.[0]).toMatchObject({
      current: 1,
      filters: { term: 'laptop', count: 0 },
    }),
  );
}, 10_000);
