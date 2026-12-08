import {
  CloseCircleOutlined,
  FilterOutlined,
  SearchOutlined,
  TableOutlined,
  UndoOutlined,
  DeleteOutlined,
  ReloadOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from '@tanstack/react-query';
import {
  Button,
  ConfigProvider,
  Empty,
  Flex,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Segmented,
  Tag,
  Switch,
  Tabs,
  Tooltip,
} from 'antd';
import zhCN from 'antd/es/locale/zh_CN.js';
import dayjs from 'dayjs';
import { useRef, useState } from 'react';
import type { Key, RefObject } from 'react';
import { createRoot } from 'react-dom/client';

import { QueryTable } from '../src/index.js';
import type {
  QueryTableColumn,
  QueryTableContext,
  QueryTableParams,
} from '../src/index.js';
import { ExampleSource } from './ExampleSource.js';
import { examples, responseAdapters } from './examples.js';
import type { Example, ResponseFormat } from './examples.js';
import { queryMembers, sampleMembers, teams, waitForResponse } from './usage/members.js';
import type { Filters, Member, Mode } from './usage/members.js';
import './style.css';

const membersKey = ['demo', 'members'] as const;

const basicColumns: QueryTableColumn<Member>[] = [
  { title: '成员', dataIndex: 'name' },
  { title: '编号', dataIndex: 'id', sorter: true },
  { title: '团队', dataIndex: 'team' },
];

const columns: QueryTableColumn<Member>[] = [
  {
    title: '成员',
    dataIndex: 'name',
    search: true,
    searchField: 'keyword',
    searchLabel: '姓名或邮箱',
    searchProps: {
      allowClear: true,
      placeholder: '搜索成员',
      className: 'keyword',
    },
    width: 220,
    render: (name, member) => (
      <Flex gap="small" align="center">
        <span className="avatar" aria-hidden="true">
          {name.slice(0, 1)}
        </span>
        <span>
          <strong className="member-name">{name}</strong>
          <span className="member-email">{member.email}</span>
        </span>
      </Flex>
    ),
  },
  {
    title: '编号',
    dataIndex: 'id',
    width: 90,
    sorter: { multiple: 1 },
    search: true,
    searchType: 'inputNumber',
    searchField: 'memberId',
    searchLabel: '成员编号',
    searchProps: {
      min: 1,
      precision: 0,
      placeholder: '例如 17',
      className: 'member-id',
    },
  },
  {
    title: '团队',
    dataIndex: 'team',
    width: 130,
    filters: teams.map((team) => ({ text: team, value: team })),
  },
  { title: '角色', dataIndex: 'role', width: 125 },
  {
    title: '状态',
    dataIndex: 'active',
    search: true,
    searchType: 'select',
    searchProps: {
      allowClear: true,
      placeholder: '全部状态',
      className: 'status',
      options: [
        { label: '已启用', value: 'enabled' },
        { label: '已停用', value: 'disabled' },
      ],
    },
    width: 115,
    render: (active: boolean) => (
      <Tag color={active ? 'success' : 'default'}>
        {active ? '已启用' : '已停用'}
      </Tag>
    ),
  },
  {
    title: '加入时间（本地）',
    dataIndex: 'joined',
    width: 175,
    localTime: true,
    sorter: { multiple: 2 },
    search: true,
    searchType: 'datepicker',
    searchField: 'joinedFrom',
    searchLabel: '加入日期起点',
    searchProps: {
      showTime: false,
      format: 'YYYY-MM-DD',
      placeholder: '选择日期',
    },
  },
  {
    title: '加入时间（UTC）',
    dataIndex: 'joined',
    key: 'joinedUtc',
    width: 225,
  },
];

const client = new QueryClient();
const demoQueryOptions = {
  refetchOnWindowFocus: 'always',
} as const;

function UpdateStatus({
  fetching,
  error,
  total,
}: Pick<QueryTableContext, 'fetching' | 'error' | 'total'>) {
  let message = '';
  if (fetching) message = '更新中';
  else if (error != null) message = '更新失败';
  else if (total !== undefined) message = '更新完成';

  return (
    <span className="result-count" role="status">
      {message}
    </span>
  );
}

function RefreshButton({
  fetching,
  refresh,
}: Pick<QueryTableContext, 'fetching' | 'refresh'>) {
  return (
    <Tooltip title="刷新">
      <Button
        aria-label="刷新"
        icon={<ReloadOutlined aria-hidden />}
        loading={fetching}
        onClick={refresh}
      />
    </Tooltip>
  );
}

function MemberExample({
  example,
  members,
}: {
  example: Example;
  members: RefObject<Member[]>;
}) {
  const queryClient = useQueryClient();
  const [showRefresh, setShowRefresh] = useState(true);
  const [mode, setMode] = useState<Mode>('paged');
  const [format, setFormat] = useState<ResponseFormat>('items');
  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);
  const [lastRequest, setLastRequest] = useState<{
    params: QueryTableParams<Filters>;
    count: number;
  }>();
  const [response, setResponse] = useState<{ raw: object; mapped: object }>();
  const [resetCount, setResetCount] = useState(0);
  const [form] = Form.useForm<{ memberId?: number }>();
  const failNextRequest = useRef(false);
  const linked = example === 'linked';

  function findMember(memberId: number) {
    form.setFieldValue('memberId', memberId);
    form.submit();
  }

  const linkedColumns: QueryTableColumn<Member>[] = [
    ...columns,
    {
      title: '操作',
      key: 'actions',
      render: (_, record) => (
        <Button
          type="link"
          icon={<FilterOutlined aria-hidden />}
          onClick={() => findMember(record.id)}
        >
          筛选此人
        </Button>
      ),
    },
  ];

  async function requestMembers(
    params: QueryTableParams<Filters>,
    signal: AbortSignal,
  ) {
    setLastRequest((previous) => ({
      params,
      count: (previous?.count ?? 0) + 1,
    }));
    const fail = failNextRequest.current;
    failNextRequest.current = false;
    await waitForResponse(signal);
    if (fail) throw new Error('模拟请求失败');
    const result = queryMembers(members.current, params, mode);
    if (example !== 'basic' || !('rows' in result)) return result;

    if (format === 'records') {
      const raw = { data: { records: result.rows, total: result.total } };
      const mapped = { rows: raw.data.records, total: raw.data.total };
      setResponse({ raw, mapped });
      return mapped;
    }

    const raw = { items: result.rows, total: result.total };
    const mapped = { rows: raw.items, total: raw.total };
    setResponse({ raw, mapped });
    return mapped;
  }

  async function removeSelectedMembers() {
    const keys = new Set(selectedRowKeys);
    members.current = members.current.filter(({ id }) => !keys.has(id));
    setSelectedRowKeys([]);
    await queryClient.invalidateQueries({ queryKey: membersKey });
  }

  const queryKey = [...membersKey, example, mode];

  if (example === 'basic') {
    return (
      <div className="example-grid">
        <div className="example-workspace">
          <Flex className="mode-bar" align="center" gap="middle" wrap>
            <Segmented<ResponseFormat>
              aria-label="接口返回格式"
              value={format}
              onChange={(nextFormat) => {
                setResponse(undefined);
                setFormat(nextFormat);
              }}
              options={[
                { label: 'items / total', value: 'items' },
                { label: 'data.records / data.total', value: 'records' },
              ]}
            />
            <Flex align="center" gap="small">
              <label htmlFor="show-refresh">显示刷新按钮</label>
              <Switch
                id="show-refresh"
                checked={showRefresh}
                onChange={setShowRefresh}
              />
            </Flex>
          </Flex>
          <section className="panel table-panel" aria-label="成员列表">
            <QueryTable<Member>
              queryKey={[...queryKey, format]}
              columns={basicColumns}
              request={requestMembers}
              queryOptions={demoQueryOptions}
              toolbar={({ fetching, refresh, error, total }) => (
                <Flex
                  className="toolbar"
                  justify="space-between"
                  align="center"
                  gap="small"
                >
                  <Flex align="baseline" gap="small" wrap>
                    <h2>成员列表</h2>
                    <UpdateStatus
                      fetching={fetching}
                      error={error}
                      total={total}
                    />
                  </Flex>
                  {showRefresh && (
                    <RefreshButton fetching={fetching} refresh={refresh} />
                  )}
                </Flex>
              )}
            />
          </section>
        </div>
        <ExampleSource
          snippets={{
            ...examples.basic.snippets,
            响应取数: responseAdapters[format],
          }}
          request={lastRequest}
          response={response}
        />
      </div>
    );
  }

  return (
    <div className="example-grid">
      <div className="example-workspace">
        <div className="mode-bar">
          <Segmented<Mode>
            aria-label="数据加载方式"
            value={mode}
            onChange={(nextMode) => {
              if (linked) form.resetFields();
              setMode(nextMode);
            }}
            options={[
              { label: '服务端分页', value: 'paged' },
              { label: '整表加载', value: 'all' },
            ]}
          />
        </div>
        <QueryTable<Member, Filters>
          key={resetCount}
          queryKey={queryKey}
          request={requestMembers}
          queryOptions={demoQueryOptions}
          columns={linked ? linkedColumns : columns}
          pagination={
            mode === 'paged'
              ? {
                  defaultPageSize: 8,
                  showSizeChanger: true,
                  pageSizeOptions: [8, 16, 24],
                }
              : false
          }
          labels={{ error: '模拟请求失败，请重试' }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="没有符合条件的成员"
              />
            ),
          }}
          rowSelection={{
            selectedRowKeys,
            onChange: setSelectedRowKeys,
            preserveSelectedRowKeys: true,
          }}
          search={
            linked
              ? false
              : {
                  ...(example === 'fields'
                    ? {
                        fields: (
                          <Form.Item
                            name="keyword"
                            label="姓名或邮箱"
                            rules={[{ min: 2, message: '至少输入两个字符' }]}
                          >
                            <Input
                              allowClear
                              placeholder="例如 林晓"
                              className="keyword"
                            />
                          </Form.Item>
                        ),
                        initialValues: { keyword: '林晓' },
                      }
                    : {}),
                  mapValues: ({ keyword, active, memberId, joinedFrom }) => ({
                    keyword:
                      typeof keyword === 'string'
                        ? keyword.trim() || undefined
                        : undefined,
                    active:
                      typeof active === 'string'
                        ? active === 'enabled'
                        : undefined,
                    memberId:
                      typeof memberId === 'number' ? memberId : undefined,
                    joinedFrom: dayjs.isDayjs(joinedFrom)
                      ? joinedFrom.startOf('day').toISOString()
                      : undefined,
                  }),
                }
          }
          toolbar={({ fetching, refresh, total, error }) => (
            <Flex
              justify="space-between"
              align="center"
              gap="small"
              wrap
              className="toolbar"
            >
              <Flex align="baseline" gap="small" wrap>
                <h2>成员列表</h2>
                {total !== undefined && (
                  <span className="result-count">共 {total} 人</span>
                )}
                <UpdateStatus fetching={fetching} error={error} total={total} />
              </Flex>
              <Flex align="center" gap="small" wrap>
                {selectedRowKeys.length > 0 && (
                  <span className="result-count">
                    已选 {selectedRowKeys.length} 项
                  </span>
                )}
                {selectedRowKeys.length > 0 && (
                  <>
                    <Popconfirm
                      title={`删除已选的 ${selectedRowKeys.length} 位成员？`}
                      description="删除仅作用于当前演示，重新加载页面可恢复数据。"
                      okText="确认删除"
                      cancelText="取消"
                      okButtonProps={{
                        danger: true,
                        icon: <DeleteOutlined aria-hidden />,
                      }}
                      cancelButtonProps={{
                        icon: <CloseCircleOutlined aria-hidden />,
                      }}
                      onConfirm={removeSelectedMembers}
                    >
                      <Button danger icon={<DeleteOutlined aria-hidden />}>
                        删除所选
                      </Button>
                    </Popconfirm>
                    <Button
                      icon={<CloseCircleOutlined aria-hidden />}
                      onClick={() => setSelectedRowKeys([])}
                    >
                      清除选择
                    </Button>
                  </>
                )}
                <Button
                  icon={<WarningOutlined aria-hidden />}
                  disabled={fetching}
                  onClick={() => {
                    failNextRequest.current = true;
                    void refresh();
                  }}
                >
                  模拟失败
                </Button>
                <RefreshButton fetching={fetching} refresh={refresh} />
              </Flex>
            </Flex>
          )}
          renderLayout={({ searchForm, search, toolbar, errorView, table }) => (
            <>
              <section className="panel filter-panel" aria-label="筛选成员">
                {linked ? (
                  <Form
                    form={form}
                    layout="vertical"
                    onFinish={({ memberId }) =>
                      search({ memberId: memberId ?? undefined })
                    }
                  >
                    <Flex gap="small" align="end" wrap>
                      <Form.Item
                        name="memberId"
                        label="成员编号"
                        rules={[
                          { type: 'number', min: 1, message: '编号至少为 1' },
                        ]}
                      >
                        <InputNumber
                          placeholder="例如 17"
                          precision={0}
                          className="member-id"
                        />
                      </Form.Item>
                      <Form.Item>
                        <Flex gap="small" wrap>
                          <Button
                            type="primary"
                            htmlType="submit"
                            icon={<SearchOutlined aria-hidden />}
                          >
                            查询
                          </Button>
                          <Button
                            icon={<FilterOutlined aria-hidden />}
                            onClick={() => findMember(17)}
                          >
                            查找成员 17
                          </Button>
                          <Button
                            icon={<UndoOutlined aria-hidden />}
                            onClick={() => {
                              form.resetFields();
                              search({});
                            }}
                          >
                            重置搜索
                          </Button>
                          <Button
                            icon={<UndoOutlined aria-hidden />}
                            onClick={() => {
                              form.resetFields();
                              setSelectedRowKeys([]);
                              setResetCount((count) => count + 1);
                            }}
                          >
                            整表重置
                          </Button>
                        </Flex>
                      </Form.Item>
                    </Flex>
                  </Form>
                ) : (
                  searchForm
                )}
              </section>
              <section className="panel table-panel" aria-label="成员列表">
                {toolbar}
                {errorView}
                {table}
              </section>
            </>
          )}
        />
      </div>
      <ExampleSource
        snippets={examples[example].snippets}
        request={lastRequest}
      />
    </div>
  );
}

function Demo() {
  const members = useRef(sampleMembers);
  const [example, setExample] = useState<Example>('basic');

  return (
    <main className="page">
      <header className="header">
        <span className="product">
          <TableOutlined aria-hidden />
          Ant Design QueryTable
        </span>
        <a href="https://github.com/wanliyunyan/antd-query-table">GitHub</a>
      </header>
      <div className="introduction">
        <h1>QueryTable 示例</h1>
        <p>在成员列表中操作，查看对应的接入代码和实际请求参数。</p>
      </div>
      <Tabs
        className="example-tabs"
        activeKey={example}
        onChange={(key) => setExample(key as Example)}
        destroyOnHidden
        items={(Object.keys(examples) as Example[]).map((key) => ({
          key,
          label: examples[key].label,
          children: (
            <>
              <p className="example-description">{examples[key].description}</p>
              <MemberExample example={key} members={members} />
            </>
          ),
        }))}
      />
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <ConfigProvider
    locale={zhCN}
    button={{ autoInsertSpace: false }}
    theme={{
      token: {
        colorPrimary: '#2454a6',
        borderRadius: 8,
        fontFamily:
          'Inter, system-ui, -apple-system, "PingFang SC", sans-serif',
      },
    }}
  >
    <QueryClientProvider client={client}>
      <Demo />
    </QueryClientProvider>
  </ConfigProvider>,
);
