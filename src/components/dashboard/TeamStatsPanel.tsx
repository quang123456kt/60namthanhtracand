import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Calendar } from 'lucide-react';
import {
  apiClient,
  ApiError,
  type TeamStatsAnalyticsPayload,
} from '../../utils/apiClient';

interface TeamStatsPanelProps {
  onError: (msg: string) => void;
}

const PERIOD_OPTIONS = [
  { value: 'day', label: 'Hôm nay' },
  { value: 'week', label: 'Tuần này' },
  { value: 'month', label: 'Tháng này' },
  { value: 'quarter', label: 'Quý này' },
  { value: 'year', label: 'Năm nay' },
  { value: 'all', label: 'Tất cả' },
  { value: 'custom', label: 'Tùy chỉnh' },
] as const;

const TEAM_PIE_COLORS = ['#800000', '#124734', '#B45309', '#1D4ED8', '#57534E'];

export const TeamStatsPanel: React.FC<TeamStatsPanelProps> = ({ onError }) => {
  const [period, setPeriod] = useState<string>('all');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [data, setData] = useState<TeamStatsAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = async () => {
    setLoading(true);
    try {
      const res = await apiClient.getTeamStatsAnalytics({
        period,
        fromDate: period === 'custom' ? fromDate || undefined : undefined,
        toDate: period === 'custom' ? toDate || undefined : undefined,
      });
      setData(res);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể tải thống kê theo tổ công tác.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (period === 'custom' && !fromDate && !toDate) return;
    void fetchStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, fromDate, toDate]);

  const pieData = (data?.teams || [])
    .filter((t) => t.totalCases > 0)
    .map((t) => ({ name: t.shortName, value: t.totalCases }));

  return (
    <div className="space-y-6">
      {/* Header & Period Filter */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-editorial text-xl sm:text-2xl font-bold text-stone-900 dark:text-white flex items-center gap-2">
              <BarChart3 className="h-6 w-6 text-[#800000] dark:text-amber-300" />
              THỐNG KÊ KẾT QUẢ CÔNG TÁC THEO TỔ
            </h1>
            <p className="text-xs text-stone-500 mt-0.5">
              Số liệu tổng hợp trực tiếp từ cơ sở dữ liệu máy chủ cho 05 tổ công tác Công an cấp xã (không sử dụng số liệu giả định).
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchStats()}
            className="rounded-xl border border-stone-300 dark:border-stone-700 px-3.5 py-2 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            Làm mới số liệu
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Calendar className="h-4 w-4 text-stone-500 mr-1" />
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setPeriod(opt.value)}
              className={`rounded-xl px-3 py-1.5 font-semibold border transition-colors ${
                period === opt.value
                  ? 'bg-[#124734] text-white border-[#124734]'
                  : 'bg-stone-50 dark:bg-stone-950 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {period === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
            <label className="flex items-center gap-2">
              <span className="font-semibold">Từ ngày</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5"
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="font-semibold">Đến ngày</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5"
              />
            </label>
          </div>
        )}
      </div>

      {loading && !data ? (
        <p className="py-10 text-center text-sm text-stone-500">Đang tổng hợp số liệu thống kê...</p>
      ) : (
        data && (
          <>
            {/* Summary KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: 'Tổng hồ sơ', value: data.totals.totalCases },
                { label: 'Đang xử lý', value: data.totals.inProgressCount },
                { label: 'Đã hoàn thành', value: data.totals.completedCount },
                { label: 'Quá hạn', value: data.totals.overdueCount },
                { label: 'Tỷ lệ đúng hạn', value: `${data.totals.onTimeRate}%` },
                {
                  label: 'Mức độ hài lòng',
                  value:
                    data.totals.ratedCount > 0
                      ? `${data.totals.satisfactionRate}% (${data.totals.avgRating}/5)`
                      : 'Chưa có đánh giá',
                },
              ].map((k) => (
                <div
                  key={k.label}
                  className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4"
                >
                  <p className="text-[11px] font-medium text-stone-500">{k.label}</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#124734] dark:text-emerald-300 tabular-nums">
                    {k.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5">
                <h2 className="text-sm font-bold mb-3">Biểu đồ cột tiến độ xử lý theo 05 tổ</h2>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.teams}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                      <XAxis dataKey="shortName" fontSize={11} />
                      <YAxis allowDecimals={false} fontSize={11} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="inProgressCount" name="Đang xử lý" fill="#B45309" isAnimationActive={false} />
                      <Bar dataKey="completedCount" name="Hoàn thành" fill="#124734" isAnimationActive={false} />
                      <Bar dataKey="overdueCount" name="Quá hạn" fill="#B91C1C" isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5">
                <h2 className="text-sm font-bold mb-3">Biểu đồ tròn tỷ trọng hồ sơ theo tổ</h2>
                {pieData.length === 0 ? (
                  <div className="h-72 flex items-center justify-center text-xs text-stone-500 text-center px-4">
                    Chưa có hồ sơ nào được phân công cho 05 tổ công tác trong khoảng thời gian đã chọn.
                  </div>
                ) : (
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={pieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={88}
                          label
                          isAnimationActive={false}
                        >
                          {pieData.map((_, idx) => (
                            <Cell key={idx} fill={TEAM_PIE_COLORS[idx % TEAM_PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>

            {/* Summary Table */}
            <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold text-sm">Bảng tổng hợp kết quả theo 05 tổ công tác</h2>
                {data.totals.unassignedTeamCases > 0 && (
                  <span className="text-xs text-stone-500">
                    Lưu ý: Có {data.totals.unassignedTeamCases} hồ sơ chưa gắn tổ công tác cấp xã.
                  </span>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 uppercase text-stone-500">
                    <tr>
                      <th className="px-3 py-2.5">Tổ công tác</th>
                      <th className="px-3 py-2.5 text-right">Tổng</th>
                      <th className="px-3 py-2.5 text-right">Tiếp nhận</th>
                      <th className="px-3 py-2.5 text-right">Đang xử lý</th>
                      <th className="px-3 py-2.5 text-right">Hoàn thành</th>
                      <th className="px-3 py-2.5 text-right">Quá hạn</th>
                      <th className="px-3 py-2.5 text-right">Đúng hạn (%)</th>
                      <th className="px-3 py-2.5 text-right">TG xử lý TB (ngày)</th>
                      <th className="px-3 py-2.5 text-right">Hài lòng công dân</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                    {data.teams.map((row) => (
                      <tr key={row.teamCode} className="hover:bg-stone-50 dark:hover:bg-stone-950/60">
                        <td className="px-3 py-2.5 font-semibold text-stone-900 dark:text-white">
                          {row.teamName}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums">
                          {row.totalCases}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {row.receivedCount}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-amber-700 dark:text-amber-300 tabular-nums">
                          {row.inProgressCount}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-[#124734] dark:text-emerald-300 tabular-nums">
                          {row.completedCount}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-red-700 dark:text-red-400 tabular-nums">
                          {row.overdueCount}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                          {row.completedCount > 0 ? `${row.onTimeRate}%` : '-'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {row.completedCount > 0 ? row.avgProcessingDays : '-'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {row.ratedCount > 0
                            ? `${row.satisfactionRate}% (${row.avgRating}/5)`
                            : 'Chưa có'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
};
