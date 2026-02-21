import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { useProjects } from "@/hooks/useProjects";
import { useQuery } from "@tanstack/react-query";
import { analyticsApi } from "@/lib/api";
import { Progress } from "@/components/ui/progress";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts";

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-border bg-card px-3 py-2 shadow-lg">
      <p className="text-xs font-medium text-foreground">{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} className="text-xs text-muted-foreground">{p.value} tasks</p>
      ))}
    </div>
  );
};

const PieTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-border bg-card px-3 py-2 shadow-lg">
      <p className="text-xs font-medium text-foreground">{payload[0].name}</p>
      <p className="text-xs text-muted-foreground">{payload[0].value} tasks</p>
    </div>
  );
};

function ChartContainer({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <div
      className="rounded-xl border border-border bg-card p-5 animate-fade-in"
      style={{ animationDelay: `${delay}ms`, animationFillMode: "both" }}
    >
      {children}
    </div>
  );
}

export default function Analytics() {
  const { projectId } = useParams<{ projectId?: string }>();
  const { data: projects = [] } = useProjects();
  const project = projects.find((p) => p.id === projectId);

  const { data: analytics } = useQuery({
    queryKey: ["analytics", projectId],
    queryFn: async () => {
      const { data } = await analyticsApi.get(projectId);
      return data;
    },
  });

  const statusData = useMemo(() => {
    if (!analytics) return [];
    const c = analytics.statusCounts;
    return [
      { name: "To Do", value: c.todo, fill: "hsl(220 9% 46%)" },
      { name: "In Progress", value: c.in_progress, fill: "hsl(235 78% 74%)" },
      { name: "Review", value: c.review, fill: "hsl(45 97% 56%)" },
      { name: "Done", value: c.done, fill: "hsla(160 60% 52% / 0.8)" },
    ];
  }, [analytics]);

  const priorityData = useMemo(() => {
    if (!analytics) return [];
    const c = analytics.priorityCounts;
    return [
      { name: "Low", value: c.low, fill: "hsl(220 9% 46%)" },
      { name: "Medium", value: c.medium, fill: "hsl(213 94% 68%)" },
      { name: "High", value: c.high, fill: "hsl(27 96% 61%)" },
      { name: "Urgent", value: c.urgent, fill: "hsl(0 94% 71%)" },
    ];
  }, [analytics]);

  const workload = analytics?.memberStats ?? [];

  const statCards = [
    { label: "Completion Rate", value: `${analytics?.completionRate ?? 0}%`, accent: "bg-green-500" },
    { label: "Overdue", value: analytics?.overdueCount ?? 0, accent: "bg-red-500" },
    { label: "Total Tasks", value: analytics?.totalTasks ?? 0, accent: "bg-primary" },
    { label: "In Progress", value: analytics?.inProgressCount ?? 0, accent: "bg-amber-500" },
  ];

  return (
    <div className="p-8 page-enter">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-foreground">Analytics</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {project ? `Showing stats for ${project.name}` : "Showing stats across all your projects"}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((s, i) => (
          <div
            key={s.label}
            className="relative overflow-hidden rounded-lg border border-border bg-card p-5 transition-all duration-200 hover:border-[hsl(0_0%_100%/0.1)] hover:shadow-md animate-fade-in"
            style={{ animationDelay: `${i * 50}ms`, animationFillMode: "both" }}
          >
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{s.label}</p>
            <p className="mt-2 text-3xl font-bold text-foreground">{s.value}</p>
            <div className={`absolute bottom-0 left-0 h-1 w-full ${s.accent}`} />
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <ChartContainer delay={0}>
          <h2 className="mb-4 text-sm font-semibold text-foreground">Tasks by Status</h2>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={statusData}>
              <XAxis dataKey="name" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} axisLine={{ stroke: "hsl(var(--border))" }} tickLine={false} />
              <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: "hsl(var(--accent) / 0.1)" }} />
              <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                {statusData.map((entry, i) => (
                  <Cell key={i} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartContainer>

        <ChartContainer delay={100}>
          <h2 className="mb-4 text-sm font-semibold text-foreground">Tasks by Priority</h2>
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie data={priorityData} cx="50%" cy="45%" innerRadius={55} outerRadius={85} paddingAngle={3} dataKey="value">
                {priorityData.map((entry, i) => (
                  <Cell key={i} fill={entry.fill} />
                ))}
              </Pie>
              <Tooltip content={<PieTooltip />} />
              <Legend verticalAlign="bottom" iconType="circle" iconSize={8} formatter={(value: string) => <span className="text-xs text-muted-foreground">{value}</span>} />
            </PieChart>
          </ResponsiveContainer>
        </ChartContainer>
      </div>

      {workload.length > 0 && (
        <ChartContainer delay={200}>
          <h2 className="mb-4 text-sm font-semibold text-foreground">Team Workload</h2>
          <div className="space-y-4">
            {workload.map((w) => (
              <div key={w.id} className="flex items-center gap-4">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium text-foreground">
                  {w.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <p className="truncate text-sm font-medium text-foreground">{w.name}</p>
                    <span className="text-xs text-muted-foreground">{w.done}/{w.total} done</span>
                  </div>
                  <Progress value={w.total > 0 ? Math.round((w.done / w.total) * 100) : 0} className="mt-1 h-1.5" />
                </div>
              </div>
            ))}
          </div>
        </ChartContainer>
      )}
    </div>
  );
}
