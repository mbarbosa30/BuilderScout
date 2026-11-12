import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from "recharts";

export default function LandingRadarExample() {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <RadarChart
        data={[
          { dim: "Code", val: 78 },
          { dim: "Social", val: 52 },
          { dim: "Onchain", val: 88 },
          { dim: "Verify", val: 65 },
          { dim: "Ecosystem", val: 71 },
        ]}
        margin={{ top: 5, right: 20, bottom: 5, left: 20 }}
      >
        <PolarGrid stroke="var(--color-foreground)" opacity={0.07} />
        <PolarAngleAxis
          dataKey="dim"
          tick={{ fontSize: 10, fill: "var(--color-muted-foreground)", fontFamily: "monospace" }}
        />
        <PolarRadiusAxis tick={false} axisLine={false} domain={[0, 100]} />
        <Radar dataKey="val" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.18} strokeWidth={1.5} />
      </RadarChart>
    </ResponsiveContainer>
  );
}
