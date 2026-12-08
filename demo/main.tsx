import {
  CloseCircleOutlined,
  FilterOutlined,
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
  Card,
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
  Typography,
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
import AdvancedExample from './usage/AdvancedExample.js';
import IntegrationExample from './usage/IntegrationExample.js';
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
    },
    width: 220,
    render: (name, member) => (
      <Flex vertical>
        <Typography.Text strong>{name}</Typography.Text>
        <Typography.Text type="secondary">{member.email}</Typography.Text>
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

const client = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: 'always' } },
});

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
    <Typography.Text type="secondary" role="status">{message}</Typography.Text>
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
        <Flex vertical gap="middle">
          <Flex align="center" gap="middle" wrap>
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
          <Card size="small" role="region" aria-label="成员列表">
            <QueryTable<Member>
              queryKey={[...queryKey, format]}
              columns={basicColumns}
              request={requestMembers}
              toolbar={({ fetching, refresh, error, total }) => (
                <Flex
                  justify="space-between"
                  align="center"
                  gap="small"
                >
                  <Flex align="baseline" gap="small" wrap>
                    <Typography.Text strong>成员列表</Typography.Text>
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
          </Card>
        </Flex>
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
      <Flex vertical gap="middle" align="stretch">
        <div>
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
          queryKey={queryKey}
          request={requestMembers}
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
          labels={{
            error: '模拟请求失败，请重试',
            reset: linked ? '重置搜索' : undefined,
          }}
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
              ? {
                  form,
                  fields: (
                    <Form.Item
                      name="memberId"
                      label="成员编号"
                      rules={[{ type: 'number', min: 1, message: '编号至少为 1' }]}
                    >
                      <InputNumber placeholder="例如 17" precision={0} />
                    </Form.Item>
                  ),
                  mapValues: ({ memberId }) => ({
                    memberId: typeof memberId === 'number' ? memberId : undefined,
                  }),
                }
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
          toolbar={({ fetching, refresh, total, error, params }) => (
            <Flex
              justify="space-between"
              align="center"
              gap="small"
              wrap
            >
              <Flex align="baseline" gap="small" wrap>
                <Typography.Text strong>成员列表</Typography.Text>
                {total !== undefined && (
                  <Typography.Text type="secondary">共 {total} 人</Typography.Text>
                )}
                {linked && mode === 'paged' && (
                  <Typography.Text type="secondary">第 {params.current} 页 · 每页 {params.pageSize} 条</Typography.Text>
                )}
                <UpdateStatus fetching={fetching} error={error} total={total} />
              </Flex>
              <Flex align="center" gap="small" wrap>
                {selectedRowKeys.length > 0 && (
                  <Typography.Text type="secondary">已选 {selectedRowKeys.length} 项</Typography.Text>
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
          renderLayout={({ searchForm, toolbar, errorView, table, params, resetTable }) => (
            <>
              <Card size="small" role="region" aria-label="筛选成员">
                {linked ? (
                  <Flex align="end" gap="small" wrap>
                    {searchForm}
                    <Form.Item>
                      <Flex gap="small" wrap>
                        <Button icon={<FilterOutlined aria-hidden />} onClick={() => findMember(17)}>
                          查找成员 17
                        </Button>
                        <Button icon={<UndoOutlined aria-hidden />} onClick={resetTable}>
                          整表重置
                        </Button>
                      </Flex>
                    </Form.Item>
                  </Flex>
                ) : searchForm}
              </Card>
              <Card size="small" role="region" aria-label="成员列表">
                <Flex vertical gap="small">
                  {toolbar}
                  {errorView}
                  {table}
                  {linked && (
                    <details>
                      <summary>当前生效的查询参数</summary>
                      <pre className="demo-code">{JSON.stringify(params, null, 2)}</pre>
                    </details>
                  )}
                </Flex>
              </Card>
            </>
          )}
        />
      </Flex>
      <ExampleSource
        snippets={examples[example].snippets}
        request={lastRequest}
      />
    </div>
  );
}

function StandalonePreview({ example }: { example: 'integration' | 'advanced' }) {
  const [request, setRequest] = useState<{ params: object; count: number }>();
  const Preview = example === 'advanced' ? AdvancedExample : IntegrationExample;

  return (
    <div className="example-grid">
      <div>
        <Preview
          onRequest={(params) => setRequest((previous) => ({
            params,
            count: (previous?.count ?? 0) + 1,
          }))}
        />
      </div>
      <ExampleSource snippets={examples[example].snippets} request={request} />
    </div>
  );
}

function Demo() {
  const members = useRef(sampleMembers);
  const [example, setExample] = useState<Example>(() => {
    const name = new URLSearchParams(window.location.search).get('example');
    return name && Object.hasOwn(examples, name) ? (name as Example) : 'basic';
  });

  return (
    <main className="demo-page">
      <Flex component="header" justify="space-between" align="center" gap="small">
        <Typography.Title level={2}><TableOutlined aria-hidden /> QueryTable 示例</Typography.Title>
        <Typography.Link href="https://github.com/wanliyunyan/antd-query-table">GitHub</Typography.Link>
      </Flex>
      <Tabs
        activeKey={example}
        onChange={(key) => setExample(key as Example)}
        destroyOnHidden
        items={(Object.keys(examples) as Example[]).map((key) => ({
          key,
          label: examples[key].label,
          children: (
            <>
              <Typography.Paragraph type="secondary">{examples[key].description}</Typography.Paragraph>
              {key === 'integration' || key === 'advanced' ? (
                <StandalonePreview example={key} />
              ) : (
                <MemberExample example={key} members={members} />
              )}
            </>
          ),
        }))}
      />
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <ConfigProvider locale={zhCN}>
    <QueryClientProvider client={client}>
      <Demo />
    </QueryClientProvider>
  </ConfigProvider>,
);
