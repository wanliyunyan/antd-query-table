import { Segmented } from 'antd';
import { useState } from 'react';

import { QueryTable } from '../../src/index.js';
import type { QueryTableColumn, QueryTableParams } from '../../src/index.js';
import { queryMembers, sampleMembers, waitForResponse } from './members.js';
import type { Member } from './members.js';
import { MembersProvider, RefreshToolbar } from './shared.js';

type Format = 'items' | 'records';

const columns: QueryTableColumn<Member>[] = [
  { title: '成员', dataIndex: 'name' },
  { title: '编号', dataIndex: 'id', sorter: true },
  { title: '团队', dataIndex: 'team' },
];

export default function BasicExample({ showRefresh = true }: { showRefresh?: boolean }) {
  const [format, setFormat] = useState<Format>('items');

  async function request(params: QueryTableParams, signal: AbortSignal) {
    await waitForResponse(signal);
    const { rows, total } = queryMembers(sampleMembers, params, 'paged');
    if (format === 'records') {
      const { data } = { data: { records: rows, total } };
      return { rows: data.records, total: data.total };
    }
    const response = { items: rows, total };
    return { rows: response.items, total: response.total };
  }

  return (
    <MembersProvider>
      <Segmented<Format>
        aria-label="接口返回格式"
        value={format}
        onChange={setFormat}
        options={[
          { label: 'items / total', value: 'items' },
          { label: 'data.records / data.total', value: 'records' },
        ]}
      />
      <QueryTable<Member>
        queryKey={['members', format]}
        columns={columns}
        request={request}
        queryOptions={{ refetchOnWindowFocus: 'always' }}
        toolbar={(context) => <RefreshToolbar {...context} showRefresh={showRefresh} />}
      />
    </MembersProvider>
  );
}
