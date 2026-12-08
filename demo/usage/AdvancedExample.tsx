import {
  ReloadOutlined,
  SearchOutlined,
  StopOutlined,
  SwapOutlined,
  UndoOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Card, Flex, Form, Input, Select, Switch, Typography } from 'antd';
import { useRef, useState } from 'react';

import { QueryTable } from '../../src/index.js';
import type { QueryTableHandle, QueryTableParams } from '../../src/index.js';
import { queryMembers, sampleMembers, teams, waitForResponse } from './members.js';
import type { Filters, Member } from './members.js';
import { RefreshToolbar } from './shared.js';

type RequestObserver = (params: QueryTableParams<Filters>) => void;
type SortOrder = 'ascend' | 'descend' | null;

const queryKey = ['advanced', 'members'] as const;

function AdvancedTable({ onRequest }: { onRequest?: RequestObserver }) {
  const queryClient = useQueryClient();
  const tableRef = useRef<QueryTableHandle<Filters>>(null);
  const failNextRequest = useRef(false);
  const [enabled, setEnabled] = useState(true);
  const [polling, setPolling] = useState(false);
  const [keepFresh, setKeepFresh] = useState(false);
  const [sortOrder, setSortOrder] = useState<SortOrder>(null);
  const [teamFilters, setTeamFilters] = useState<string[]>([]);
  const [cancelled, setCancelled] = useState(0);

  async function request(params: QueryTableParams<Filters>, signal: AbortSignal) {
    onRequest?.(params);
    const fail = failNextRequest.current;
    failNextRequest.current = false;
    try {
      await waitForResponse(signal, 750);
    } catch (error) {
      if (signal.aborted) setCancelled((count) => count + 1);
      throw error;
    }
    if (fail) throw new Error('模拟接口暂不可用');
    return queryMembers(sampleMembers, params, 'paged');
  }

  return (
    <Card size="small" role="region" aria-label="成员列表">
      <Flex vertical gap="middle">
        <Flex align="center" gap="middle" wrap>
          <label><Switch checked={enabled} onChange={setEnabled} /> 自动查询</label>
          <label><Switch checked={polling} onChange={setPolling} /> 每 5 秒刷新</label>
          <label><Switch checked={keepFresh} onChange={setKeepFresh} /> 数据保鲜 30 秒</label>
        </Flex>
        <Flex align="center" gap="small" wrap>
          <Button
            icon={<SwapOutlined aria-hidden />}
            onClick={() => setSortOrder((current) => current === 'descend' ? 'ascend' : 'descend')}
          >
            从表格外切换排序
          </Button>
          <Select
            aria-label="从表格外筛选团队"
            mode="multiple"
            allowClear
            value={teamFilters}
            onChange={setTeamFilters}
            options={teams.map((team) => ({ label: team, value: team }))}
            placeholder="从表格外筛选团队"
          />
          <Button icon={<SearchOutlined aria-hidden />} onClick={() => tableRef.current?.search({})}>
            查询所有成员
          </Button>
          <Button icon={<UndoOutlined aria-hidden />} onClick={() => tableRef.current?.reset()}>
            调用 ref 重置
          </Button>
        </Flex>
        <QueryTable<Member, Filters>
          ref={tableRef}
          queryKey={queryKey}
          request={request}
          initialFilters={{ keyword: '林晓' }}
          columns={[
            { title: '编号', dataIndex: 'id', sorter: true, sortOrder },
            { title: '姓名', dataIndex: 'name' },
            {
              title: '团队',
              dataIndex: 'team',
              filters: teams.map((team) => ({ text: team, value: team })),
              filteredValue: teamFilters,
            },
            { title: '邮箱', dataIndex: 'email', hidden: true },
          ]}
          onChange={(_, filters, sorter, { action }) => {
            if (action === 'sort') setSortOrder(Array.isArray(sorter) ? null : (sorter.order ?? null));
            if (action === 'filter') setTeamFilters((filters.team ?? []).map(String));
          }}
          search={{
            resetTable: true,
            fields: (
              <Form.Item name="keyword" label="姓名或邮箱">
                <Input allowClear />
              </Form.Item>
            ),
          }}
          labels={{ reset: '整表重置' }}
          pagination={{ defaultPageSize: 8, showSizeChanger: true }}
          queryOptions={{
            enabled,
            retry: false,
            staleTime: keepFresh ? 30_000 : 0,
            refetchInterval: polling ? 5_000 : false,
          }}
          renderError={(error, retry) => (
            <Alert
              showIcon
              type="error"
              title="成员查询失败"
              description={error instanceof Error ? error.message : String(error)}
              action={<Button icon={<ReloadOutlined aria-hidden />} onClick={retry}>重试此请求</Button>}
            />
          )}
          toolbar={(context) => (
            <Flex vertical gap="small">
              <RefreshToolbar {...context} />
              <Flex align="center" gap="small" wrap>
                <Button
                  icon={<WarningOutlined aria-hidden />}
                  disabled={context.fetching}
                  onClick={() => {
                    failNextRequest.current = true;
                    void tableRef.current?.refresh();
                  }}
                >
                  模拟一次失败
                </Button>
                <Button
                  icon={<StopOutlined aria-hidden />}
                  disabled={!context.fetching}
                  onClick={() => void queryClient.cancelQueries({ queryKey })}
                >
                  取消请求
                </Button>
                <Typography.Text type="secondary">已取消 {cancelled} 次</Typography.Text>
              </Flex>
            </Flex>
          )}
        />
      </Flex>
    </Card>
  );
}

export default function AdvancedExample({ onRequest }: { onRequest?: RequestObserver }) {
  const [client] = useState(() => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
    });
    queryClient.setQueryDefaults(queryKey, {
      gcTime: 60_000,
      refetchOnMount: true,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
    });
    return queryClient;
  });

  return (
    <QueryClientProvider client={client}>
      <AdvancedTable onRequest={onRequest} />
    </QueryClientProvider>
  );
}
