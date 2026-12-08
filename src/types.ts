import type { QueryKey, UseQueryOptions } from '@tanstack/react-query';
import type {
  DatePickerProps,
  FormInstance,
  InputNumberProps,
  InputProps,
  SelectProps,
  TableColumnGroupType,
  TableColumnType,
  TableProps,
} from 'antd';
import type { ReactNode } from 'react';

export type FiltersObject = Record<string, unknown>;
export type TableChange<Row extends object> = NonNullable<
  TableProps<Row>['onChange']
>;
export type ColumnFilters = Parameters<TableChange<object>>[1];
type Pagination = Exclude<TableProps<object>['pagination'], false | undefined>;

type SearchName = string | number | (string | number)[];

type SearchControl =
  | { searchType?: 'input'; searchProps?: InputProps }
  | { searchType: 'select'; searchProps?: SelectProps }
  | { searchType: 'inputNumber'; searchProps?: InputNumberProps }
  | { searchType: 'datepicker'; searchProps?: DatePickerProps };

export type ColumnSearch = SearchControl & {
  search?: boolean;
  searchField?: SearchName;
  searchLabel?: ReactNode;
};

export type QueryTableColumn<Row extends object> =
  | (TableColumnType<Row> & ColumnSearch & { localTime?: boolean })
  | (Omit<TableColumnGroupType<Row>, 'children'> & {
      children: QueryTableColumn<Row>[];
    });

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

type ReadonlyValue<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends object
    ? { readonly [K in keyof T]: ReadonlyValue<T[K]> }
    : T;

export type QueryTablePage<Row> = { rows: readonly Row[]; total: number };
export type QueryTableResult<Row> = QueryTablePage<Row> | readonly Row[];

export type QueryTableHandle<Filters extends object = FiltersObject> = {
  search: (filters: Partial<Filters>) => void;
  reset: () => void;
  resetTable: () => void;
  refresh: () => Promise<void>;
};

export type QueryTableContext<Filters extends object = FiltersObject> =
  QueryTableHandle<Filters> & {
    readonly params: ReadonlyValue<QueryTableParams<Filters>>;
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
> = Omit<TableProps<Row>, 'columns' | 'dataSource' | 'pagination'> & {
  columns?: QueryTableColumn<Row>[];
  queryKey: QueryKey;
  request: (
    params: QueryTableParams<Filters>,
    signal: AbortSignal,
  ) => Promise<QueryTableResult<Row>>;
  pagination?:
    | false
    | Omit<Pagination, 'current' | 'defaultCurrent' | 'pageSize' | 'total'>;
  initialFilters?: Partial<Filters>;
  search?:
    | boolean
    | {
        form?: FormInstance;
        resetTable?: boolean;
        fields?: ReactNode;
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
