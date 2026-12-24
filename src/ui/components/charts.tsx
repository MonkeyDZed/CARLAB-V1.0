import { Chart, type ChartConfiguration } from "chart.js/auto";
import { useEffect, useRef } from "react";

Chart.defaults.color = "#a0a0aa";
Chart.defaults.borderColor = "#383841";
Chart.defaults.font.family = '"Bahnschrift","Segoe UI",system-ui,sans-serif';
Chart.defaults.font.size = 12;

export function ChartCanvas({ config }: { config: ChartConfiguration }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const chart = new Chart(ref.current, config);
    return () => chart.destroy();
  }, [config]);
  return (
    <div className="chart-wrap">
      <canvas ref={ref} />
    </div>
  );
}
