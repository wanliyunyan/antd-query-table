import { FilterOutlined, SearchOutlined, UndoOutlined } from '@ant-design/icons';
import { Button, Flex, Form, InputNumber } from 'antd';
import { useState } from 'react';

import { QueryTable } from '../../src/index.js';
import { teams } from './members.js';
import type { Filters, Member } from './members.js';
import { MembersProvider, RefreshToolbar, requestMembers } from './shared.js';

export default function LinkedExample() {
  const [form] = Form.useForm<{ memberId?: number }>();
  const [resetCount, setResetCount] = useState(0);

  function findMember(memberId: number) {
    form.setFieldValue('memberId', memberId);
    form.submit();
  }

  return (
    <MembersProvider>
      <QueryTable<Member, Filters>
        key={resetCount}
        queryKey={['members', 'linked']}
        request={requestMembers}
        queryOptions={{ refetchOnWindowFocus: 'always' }}
        columns={[
          { title: '成员', dataIndex: 'name' },
          { title: '编号', dataIndex: 'id', sorter: true },
          {
            title: '团队',
            dataIndex: 'team',
            filters: teams.map((team) => ({ text: team, value: team })),
          },
          {
            title: '操作',
            key: 'action',
            render: (_, member) => (
              <Button type="link" icon={<FilterOutlined aria-hidden />} onClick={() => findMember(member.id)}>
                筛选此人
              </Button>
            ),
          },
        ]}
        toolbar={(context) => <RefreshToolbar {...context} />}
        renderLayout={({ search, toolbar, table, errorView }) => (
          <>
            <Form form={form} layout="vertical" onFinish={({ memberId }) => search({ memberId: memberId ?? undefined })}>
              <Flex align="end" gap="small" wrap>
                <Form.Item
                  name="memberId"
                  label="成员编号"
                  rules={[{ type: 'number', min: 1, message: '编号至少为 1' }]}
                >
                  <InputNumber precision={0} />
                </Form.Item>
                <Form.Item>
                  <Flex gap="small" wrap>
                    <Button type="primary" htmlType="submit" icon={<SearchOutlined aria-hidden />}>
                      查询
                    </Button>
                    <Button icon={<FilterOutlined aria-hidden />} onClick={() => findMember(17)}>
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
                        setResetCount((count) => count + 1);
                      }}
                    >
                      整表重置
                    </Button>
                  </Flex>
                </Form.Item>
              </Flex>
            </Form>
            {toolbar}
            {errorView}
            {table}
          </>
        )}
      />
    </MembersProvider>
  );
}
