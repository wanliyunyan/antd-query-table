import { CheckOutlined, CopyOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Flex, Tabs, Typography } from 'antd';
import { useState } from 'react';

type ExampleSourceProps = {
  snippets: Record<string, string>;
  request: { params: object; count: number } | undefined;
  response?: { raw: object; mapped: object };
};

export function ExampleSource({
  snippets,
  request,
  response,
}: ExampleSourceProps) {
  const [selected, setSelected] = useState(Object.keys(snippets)[0]);
  const [copyStatus, setCopyStatus] = useState<{
    code: string;
    copied: boolean;
  }>();
  const snippet = snippets[selected];
  const currentCopy = copyStatus?.code === snippet ? copyStatus : undefined;

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopyStatus({ code: snippet, copied: true });
    } catch {
      setCopyStatus({ code: snippet, copied: false });
    }
  }

  return (
    <Flex component="aside" vertical gap="small" aria-label="示例代码与请求参数">
      <Card
        size="small"
        title="接入代码"
        role="region"
        aria-label="接入代码"
        extra={
          <Button
            type="text"
            icon={currentCopy?.copied ? <CheckOutlined aria-hidden /> : <CopyOutlined aria-hidden />}
            onClick={copyCode}
          >
            {currentCopy?.copied ? '已复制' : '复制'}
          </Button>
        }
      >
        <Typography.Text type="secondary">
          将三个源码文件保存到同一目录，渲染示例组件的默认导出即可运行。
        </Typography.Text>
        <Tabs
          size="small"
          activeKey={selected}
          onChange={(key) => {
            setSelected(key);
            setCopyStatus(undefined);
          }}
          items={Object.entries(snippets).map(([label, code]) => ({
            key: label,
            label,
            children: (
              <pre className="demo-code" tabIndex={0}>
                <code>{code}</code>
              </pre>
            ),
          }))}
        />
        {currentCopy?.copied === false && (
          <Alert type="error" title="复制失败，可以选中代码手动复制。" />
        )}
      </Card>
      {response && (
        <>
          <Card size="small" title="接口原始响应" role="region" aria-label="接口原始响应">
            <pre className="demo-code" tabIndex={0}>{JSON.stringify(response.raw, null, 2)}</pre>
          </Card>
          <Card size="small" title="传给表格的数据" role="region" aria-label="传给表格的数据">
            <pre className="demo-code" tabIndex={0}>{JSON.stringify(response.mapped, null, 2)}</pre>
          </Card>
        </>
      )}
      <Card
        size="small"
        title="最近一次请求"
        role="region"
        aria-label="最近一次请求"
        extra={request && <Typography.Text type="secondary">已请求 {request.count} 次</Typography.Text>}
      >
        <pre className="demo-code" tabIndex={0}>
          {request ? JSON.stringify(request.params, null, 2) : '等待请求…'}
        </pre>
      </Card>
    </Flex>
  );
}
