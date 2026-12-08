import { ReloadOutlined } from '@ant-design/icons';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Button, Flex, Tooltip } from 'antd';
import type { ReactNode } from 'react';

import type { QueryTableContext, QueryTableParams } from '../../src/index.js';
import { queryMembers, sampleMembers, waitForResponse } from './members.js';
import type { Filters } from './members.js';

const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

export function MembersProvider({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

export async function requestMembers(
  params: QueryTableParams<Filters>,
  signal: AbortSignal,
) {
  await waitForResponse(signal);
  return queryMembers(sampleMembers, params, 'paged');
}

export function RefreshToolbar({
  fetching,
  refresh,
  error,
  total,
  showRefresh = true,
}: Pick<QueryTableContext, 'fetching' | 'refresh' | 'error' | 'total'> & {
  showRefresh?: boolean;
}) {
  let status = '';
  if (fetching) status = '更新中';
  else if (error != null) status = '更新失败';
  else if (total !== undefined) status = '更新完成';

  return (
    <Flex justify="space-between" align="center">
      <span role="status">{status}</span>
      {showRefresh && (
        <Tooltip title="刷新">
          <Button
            aria-label="刷新"
            icon={<ReloadOutlined aria-hidden />}
            loading={fetching}
            onClick={refresh}
          />
        </Tooltip>
      )}
    </Flex>
  );
}
