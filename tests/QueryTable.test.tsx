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
