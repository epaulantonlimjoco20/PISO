"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type ChartPoint = { label: string; amount: number };

export default function SpendingChart({ data }: { data: ChartPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={210} minWidth={0}>
      <BarChart data={data} accessibilityLayer margin={{ top: 10, right: 5, left: -15, bottom: 0 }}>
        <CartesianGrid stroke="var(--line)" vertical={false} strokeDasharray="3 5" />
        <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 12 }} dy={8} />
        <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 12 }} tickFormatter={(value) => `₱${value}`} />
        <Tooltip
          cursor={{ fill: "var(--soft)" }}
          contentStyle={{ borderRadius: 10, border: "1px solid var(--line)", background: "var(--surface)", color: "var(--ink)", fontSize: 12 }}
          formatter={(value) => [`₱${Number(value).toFixed(2)}`, "Expenses"]}
        />
        <Bar dataKey="amount" fill="var(--chart-income)" radius={[5, 5, 0, 0]} maxBarSize={34} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}
