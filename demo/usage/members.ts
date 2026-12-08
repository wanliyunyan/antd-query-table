import type { QueryTableParams } from '../../src/index.js';

export type Member = {
  id: number;
  name: string;
  email: string;
  team: string;
  role: string;
  active: boolean;
  joined: string;
};
export type Filters = {
  keyword: string;
  active: boolean;
  memberId: number;
  joinedFrom: string;
};
export type Mode = 'paged' | 'all';
const names = [
  '林晓',
  '陈子墨',
  '许安然',
  '周至远',
  '沈语宁',
  '顾清和',
  '宋嘉禾',
  '叶初夏',
  '江明轩',
  '唐依白',
  '程思齐',
  '罗星垂',
  '方沐阳',
  '梁闻溪',
  '何景行',
  '苏知雨',
];
export const teams = ['产品设计', '平台工程', '客户成功', '数据分析'];
export const sampleMembers: Member[] = Array.from({ length: 48 }, (_, index) => ({
  id: index + 1,
  name: names[index % names.length],
  email: 'member' + (index + 1) + '@example.com',
  team: teams[index % teams.length],
  role: ['管理员', '编辑者', '观察者', '编辑者'][index % 4],
  active: index % 6 !== 4,
  joined: new Date(Date.UTC(2026, 10, 28 - index, 20, 30)).toISOString(),
}));

export function queryMembers(
  members: readonly Member[],
  params: QueryTableParams<Filters>,
  mode: 'paged',
): { rows: Member[]; total: number };
export function queryMembers(
  members: readonly Member[],
  params: QueryTableParams<Filters>,
  mode: Mode,
): { rows: Member[]; total: number } | Member[];
export function queryMembers(
  members: readonly Member[],
  {
    current,
    pageSize,
    filters,
    sort,
    columnFilters,
  }: QueryTableParams<Filters>,
  mode: Mode,
) {
  const keyword = filters.keyword?.toLowerCase() ?? '';
  const filtered = members.filter(
    (member) =>
      [member.name, member.email].some((value) =>
        value.toLowerCase().includes(keyword),
      ) &&
      (filters.active === undefined || filters.active === member.active) &&
      (filters.memberId === undefined || filters.memberId === member.id) &&
      (filters.joinedFrom === undefined ||
        filters.joinedFrom <= member.joined) &&
      (!columnFilters.team?.length || columnFilters.team.includes(member.team)),
  );
  if (sort.length) {
    filtered.sort((a, b) => {
      for (const { field, order } of sort) {
        const difference =
          field === 'joined' ? a.joined.localeCompare(b.joined) : a.id - b.id;
        if (difference) return order === 'ascend' ? difference : -difference;
      }
      return 0;
    });
  }
  return mode === 'all'
    ? filtered
    : {
        rows: filtered.slice((current - 1) * pageSize, current * pageSize),
        total: filtered.length,
      };
}

export function waitForResponse(signal?: AbortSignal, delay = 350) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, delay);
    function abort() {
      clearTimeout(timer);
      reject(signal?.reason);
    }
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, { once: true });
  });
}
