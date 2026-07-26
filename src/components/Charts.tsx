import React, { useState } from 'react';
import Plot from 'react-plotly.js';
import { useProject } from '../store/ProjectContext';
import { type ChartAxisSettings } from '../store/ProjectContext';
import { energyAveragedDBA } from '../lib/acousticEngine';
import { X, Download, Calculator } from 'lucide-react';
import { exportRTA } from '../lib/parsers';

// Helper to safely strip multiple known extensions (e.g., REW's .wav.txt)
const stripExt = (name: string) => {
  let res = name;
  while (res.match(/\.(txt|csv|wav|mp3|m4a|ogg|flac|aac)$/i)) {
    res = res.substring(0, res.lastIndexOf('.'));
  }
  return res;
};

// ─── Reusable Copy Button ───────────────────────────────────────────────────
const CopyChartButton: React.FC<{ chartId: string }> = ({ chartId }) => {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async () => {
    const el = document.getElementById(chartId);
    if (!el) return;
    try {
      // Capture Plotly's rendered SVG layers directly — no plotly.js import needed
      const containerRect = el.getBoundingClientRect();
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = containerRect.width * scale;
      canvas.height = containerRect.height * scale;
      const ctx = canvas.getContext('2d')!;
      ctx.scale(scale, scale);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, containerRect.width, containerRect.height);

      // Skip SVGs that belong to the modebar toolbar
      const svgs = Array.from(el.querySelectorAll('svg')).filter(
        (svg) => !svg.closest('.modebar-container')
      );

      for (const svg of svgs) {
        const svgRect = svg.getBoundingClientRect();
        if (svgRect.width === 0 || svgRect.height === 0) continue;
        const clone = svg.cloneNode(true) as SVGElement;
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        clone.setAttribute('width', String(svgRect.width));
        clone.setAttribute('height', String(svgRect.height));
        const xml = new XMLSerializer().serializeToString(clone);
        const dataUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
        await new Promise<void>((res, rej) => {
          const img = new Image();
          img.onload = () => {
            ctx.drawImage(img,
              svgRect.left - containerRect.left,
              svgRect.top - containerRect.top,
              svgRect.width, svgRect.height);
            res();
          };
          img.onerror = rej;
          img.src = dataUrl;
        });
      }

      const blob = await new Promise<Blob>((res, rej) =>
        canvas.toBlob(b => b ? res(b) : rej(new Error('toBlob failed')), 'image/png')
      );
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy chart', err);
      alert('Failed to copy chart to clipboard.');
    }
  };

  return (
    <button
      onClick={handleCopy}
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium border transition-colors border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50"
    >
      {copied ? (
        <>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-green-500">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
          <span className="text-green-600">Copied!</span>
        </>
      ) : (
        <>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
          </svg>
          Copy Image
        </>
      )}
    </button>
  );
};

// ─── Reusable axis settings panel ───────────────────────────────────────────
interface AxisSettingsPanelProps {
  saved: ChartAxisSettings;
  onApply: (s: ChartAxisSettings) => void;
  showX?: boolean; // show frequency (Hz) x-axis controls
}

const AxisSettingsPanel: React.FC<AxisSettingsPanelProps> = ({ saved, onApply, showX = false }) => {
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState({ ...saved });

  // Sync draft when saved changes (file open / reset from parent)
  React.useEffect(() => { setDraft({ ...saved }); }, [saved]);

  const inputCls = 'w-24 border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400';
  const labelCls = 'text-xs font-medium text-slate-500 uppercase tracking-wide';

  return (
    <>
      <button
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium border transition-colors ${open ? 'bg-blue-50 border-blue-300 text-blue-700' : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'
          }`}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
        Axis Settings
      </button>

      {open && (
        <div className="mt-3 bg-slate-50 border border-slate-200 rounded-lg px-5 py-4">
          <div className="flex flex-wrap gap-6 items-end">
            {/* Y-axis */}
            <div className="space-y-1">
              <p className={labelCls}>Y-Axis</p>
              <div className="flex items-center gap-2">
                {(['yMin', 'yMax', 'yInterval'] as const).map((field, i) => (
                  <div key={field} className="flex flex-col gap-1">
                    <span className="text-xs text-slate-400">{['Min', 'Max', 'Interval'][i]}</span>
                    <input type="number" placeholder="auto" value={draft[field]}
                      onChange={(e) => setDraft((d) => ({ ...d, [field]: e.target.value }))}
                      className={inputCls} />
                  </div>
                ))}
              </div>
            </div>

            {/* X-axis (optional) */}
            {showX && (
              <div className="space-y-1">
                <p className={labelCls}>X-Axis — Frequency (Hz)</p>
                <div className="flex items-center gap-2">
                  {(['xMin', 'xMax'] as const).map((field, i) => (
                    <div key={field} className="flex flex-col gap-1">
                      <span className="text-xs text-slate-400">{['Min Hz', 'Max Hz'][i]}</span>
                      <input type="number" placeholder="auto" value={draft[field]}
                        onChange={(e) => setDraft((d) => ({ ...d, [field]: e.target.value }))}
                        className={inputCls} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-2 self-end">
              <button onClick={() => onApply({ ...draft })}
                className="px-4 py-1.5 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700 transition-colors">
                Apply
              </button>
              <button onClick={() => {
                const empty: ChartAxisSettings = { yMin: '', yMax: '', yInterval: '', xMin: '', xMax: '' };
                setDraft(empty); onApply(empty);
              }} className="px-4 py-1.5 border border-slate-300 text-slate-600 rounded-md text-sm font-medium hover:bg-slate-100 transition-colors">
                Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
// ─────────────────────────────────────────────────────────────────────────────

// Unique visual identities for up to 20 files
const TRACE_COLORS = [
  '#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6',
  '#06B6D4', '#F97316', '#EC4899', '#84CC16', '#6366F1',
  '#14B8A6', '#DC2626', '#7C3AED', '#D97706', '#0891B2',
  '#BE185D', '#15803D', '#1D4ED8', '#B45309', '#7E22CE',
];
const DASH_STYLES: Plotly.Dash[] = ['solid', 'dash', 'dot', 'dashdot', 'longdash', 'longdashdot'];
const MARKER_SYMBOLS = [
  'circle', 'square', 'diamond', 'triangle-up', 'cross',
  'x', 'star', 'hexagon', 'triangle-down', 'pentagon',
  'circle-open', 'square-open', 'diamond-open', 'triangle-up-open', 'cross-open',
  'x-open', 'star-open', 'hexagon-open', 'triangle-down-open', 'pentagon-open',
];

// Shared Plotly layout base — applied to every chart for consistent styling
const AXIS_BASE: Partial<Plotly.LayoutAxis> = {
  showline: true,
  linecolor: '#000',
  linewidth: 1,
  mirror: 'ticks',
  ticks: 'inside',
  ticklen: 5,
  tickwidth: 1,
  tickcolor: '#000',
  tickfont: { size: 13, color: '#000', family: 'Inter, sans-serif' },
  gridcolor: '#e2e8f0',
  zerolinecolor: '#cbd5e1',
};

const LEGEND_BASE: Partial<Plotly.Legend> = {
  bordercolor: '#000',
  borderwidth: 1.5,
  font: { size: 12, color: '#000', family: 'Inter, sans-serif' },
  x: 0.5,
  xanchor: 'center',
};

const FONT_BASE: Partial<Plotly.Font> = {
  family: 'Inter, sans-serif',
  size: 13,
  color: '#000',
};

const TITLE_FONT: Partial<Plotly.Font> = {
  family: 'Inter, sans-serif',
  size: 16,
  color: '#000',
  weight: 700,
};

export const MultiSpectrumChart: React.FC = () => {
  const { project, setSpectrumChartSettings } = useProject();
  const { rtaFiles } = project;
  const saved = project.spectrumChartSettings;

  // Draft state for the inputs — only committed to project on Apply
  const [draft, setDraft] = React.useState({ ...saved });
  const [settingsOpen, setSettingsOpen] = React.useState(false);

  // Sync draft if project reloaded (file open)
  React.useEffect(() => { setDraft({ ...saved }); }, [project.spectrumChartSettings]);

  if (rtaFiles.length === 0) return null;

  const handleApply = () => {
    setSpectrumChartSettings({ ...draft });
  };

  const handleReset = () => {
    const empty = { yMin: '', yMax: '', yInterval: '', xMin: '', xMax: '' };
    setDraft(empty);
    setSpectrumChartSettings(empty);
  };

  // Build axis range / dtick from saved settings
  const yRange: [number, number] | undefined =
    saved.yMin !== '' && saved.yMax !== ''
      ? [parseFloat(saved.yMin), parseFloat(saved.yMax)]
      : undefined;

  const yDtick: number | undefined =
    saved.yInterval !== '' ? parseFloat(saved.yInterval) : undefined;

  const xMin = saved.xMin !== '' ? parseFloat(saved.xMin) : null;
  const xMax = saved.xMax !== '' ? parseFloat(saved.xMax) : null;
  const xRange: [number, number] | undefined =
    xMin && xMax ? [Math.log10(xMin), Math.log10(xMax)] : undefined;

  const traces: Plotly.Data[] = rtaFiles.map((file, i) => ({
    x: file.results.bands.map((b) => b.centerFreq),
    y: file.results.bands.map((b) => b.aWeightedSPL),
    type: 'scatter',
    mode: 'lines+markers',
    name: stripExt(file.fileName),
    line: {
      color: TRACE_COLORS[i % TRACE_COLORS.length],
      dash: DASH_STYLES[Math.floor(i / TRACE_COLORS.length) % DASH_STYLES.length],
      width: 2,
    },
    marker: {
      symbol: MARKER_SYMBOLS[i % MARKER_SYMBOLS.length],
      size: 7,
      color: TRACE_COLORS[i % TRACE_COLORS.length],
    },
  }));

  const inputCls = 'w-24 border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400';
  const labelCls = 'text-xs font-medium text-slate-500 uppercase tracking-wide';

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200">
      {/* Card header */}
      <div className="px-6 pt-5 pb-0 flex items-start justify-between">
        <div>
          <h3 className="text-lg font-semibold">1/3-Octave Band Spectrum (A-Weighted)</h3>
          <p className="text-sm text-slate-500">
            {project.analysisRange === 'obsi' ? 'OBSI Standard: 400–5000 Hz' : 'Full Spectrum: 20–20000 Hz'}
          </p>
        </div>
        <div className="flex items-start gap-2 mt-1">
          <CopyChartButton chartId="spectrum-chart" />
          <button
            onClick={() => setSettingsOpen((o) => !o)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium border transition-colors ${settingsOpen
              ? 'bg-blue-50 border-blue-300 text-blue-700'
              : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'
              }`}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            Axis Settings
          </button>
        </div>
      </div>

      {/* Collapsible settings panel */}
      {settingsOpen && (
        <div className="mx-6 mt-4 mb-0 bg-slate-50 border border-slate-200 rounded-lg px-5 py-4">
          <div className="flex flex-wrap gap-6 items-end">
            {/* Y-axis */}
            <div className="space-y-1">
              <p className={labelCls}>Y-Axis (dBA)</p>
              <div className="flex items-center gap-2">
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-slate-400">Min</span>
                  <input
                    type="number"
                    placeholder="auto"
                    value={draft.yMin}
                    onChange={(e) => setDraft((d) => ({ ...d, yMin: e.target.value }))}
                    className={inputCls}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-slate-400">Max</span>
                  <input
                    type="number"
                    placeholder="auto"
                    value={draft.yMax}
                    onChange={(e) => setDraft((d) => ({ ...d, yMax: e.target.value }))}
                    className={inputCls}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-slate-400">Interval</span>
                  <input
                    type="number"
                    placeholder="auto"
                    value={draft.yInterval}
                    onChange={(e) => setDraft((d) => ({ ...d, yInterval: e.target.value }))}
                    className={inputCls}
                  />
                </div>
              </div>
            </div>

            {/* X-axis */}
            <div className="space-y-1">
              <p className={labelCls}>X-Axis — Frequency (Hz)</p>
              <div className="flex items-center gap-2">
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-slate-400">Min Hz</span>
                  <input
                    type="number"
                    placeholder="auto"
                    value={draft.xMin}
                    onChange={(e) => setDraft((d) => ({ ...d, xMin: e.target.value }))}
                    className={inputCls}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-slate-400">Max Hz</span>
                  <input
                    type="number"
                    placeholder="auto"
                    value={draft.xMax}
                    onChange={(e) => setDraft((d) => ({ ...d, xMax: e.target.value }))}
                    className={inputCls}
                  />
                </div>
              </div>
            </div>

            {/* Buttons */}
            <div className="flex gap-2 self-end">
              <button
                onClick={handleApply}
                className="px-4 py-1.5 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700 transition-colors"
              >
                Apply
              </button>
              <button
                onClick={handleReset}
                className="px-4 py-1.5 border border-slate-300 text-slate-600 rounded-md text-sm font-medium hover:bg-slate-100 transition-colors"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Chart */}
      <div className="px-6 pb-6 pt-4">
        <Plot
          divId="spectrum-chart"
          data={traces}
          layout={{
            autosize: true,
            margin: { l: 70, r: 24, t: 16, b: 120 },
            xaxis: {
              ...AXIS_BASE,
              title: { text: 'Center Frequency (Hz)', font: TITLE_FONT, standoff: 14 },
              type: 'log',
              tickmode: 'array',
              tickvals: rtaFiles[0]?.results.bands.map((b) => b.centerFreq),
              ticktext: rtaFiles[0]?.results.bands.map((b) => b.centerFreq.toString()),
              ...(xRange ? { range: xRange } : {}),
            },
            yaxis: {
              ...AXIS_BASE,
              title: { text: 'A-Weighted SPL (dBA)', font: TITLE_FONT, standoff: 14 },
              ...(yRange ? { range: yRange } : {}),
              ...(yDtick ? { dtick: yDtick } : {}),
            },
            legend: { ...LEGEND_BASE, orientation: 'h', y: -0.28 },
            plot_bgcolor: '#fff',
            paper_bgcolor: '#fff',
            font: FONT_BASE,
          }}
          config={{ responsive: true, displayModeBar: true, toImageButtonOptions: { format: 'png', scale: 2 } }}
          style={{ width: '100%', height: 400 }}
        />
      </div>
    </div>
  );
};

export const OverallDBAChart: React.FC = () => {
  const { project, setOverallDBAChartSettings } = useProject();
  const [showLeqLine, setShowLeqLine] = useState(true);
  const { rtaFiles } = project;
  if (rtaFiles.length === 0) return null;

  const labels = rtaFiles.map((f) => stripExt(f.fileName));
  const values = rtaFiles.map((f) => f.results.overallDbA);
  const energyAvg = energyAveragedDBA(values);
  const saved = project.overallDBAChartSettings;

  const yRange: [number, number] | undefined =
    saved.yMin !== '' && saved.yMax !== '' ? [parseFloat(saved.yMin), parseFloat(saved.yMax)] : undefined;
  const yDtick = saved.yInterval !== '' ? parseFloat(saved.yInterval) : undefined;

  const traces: Plotly.Data[] = [
    {
      x: labels,
      y: values,
      type: 'bar',
      marker: { color: TRACE_COLORS.slice(0, rtaFiles.length) },
      name: 'Overall dBA',
      text: values.map((v) => v.toFixed(2)),
      textposition: 'outside',
      cliponaxis: false,
    },
  ];

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200">
      <div className="px-6 pt-5 pb-0">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-lg font-semibold flex items-center gap-3">
              Overall A-Weighted Level per File
              <label className="text-xs font-normal text-slate-500 flex items-center gap-1 cursor-pointer bg-slate-100 px-2 py-1 rounded hover:bg-slate-200 transition-colors">
                <input 
                  type="checkbox" 
                  checked={showLeqLine} 
                  onChange={(e) => setShowLeqLine(e.target.checked)}
                  className="rounded border-slate-300 text-blue-500 focus:ring-blue-500"
                />
                Show Leq Line
              </label>
            </h3>
            <p className="text-sm text-slate-500">Individual overall dBA for the active analysis range</p>
          </div>
          <div className="flex items-start gap-3">
            <div className="text-right bg-blue-50 border border-blue-200 rounded-lg px-4 py-3">
              <p className="text-xs font-semibold text-blue-500 uppercase tracking-wide">Energy-Averaged Leq</p>
              <p className="text-3xl font-bold text-blue-700">{energyAvg.toFixed(2)} <span className="text-sm font-normal">dBA</span></p>
              <p className="text-xs text-slate-400 mt-1">Correct Leq formula (IEC/ISO)</p>
            </div>
            <div className="flex flex-col gap-2">
              <CopyChartButton chartId="overall-dba-chart" />
              <AxisSettingsPanel saved={saved} onApply={setOverallDBAChartSettings} showX={false} />
            </div>
          </div>
        </div>
      </div>
      <div className="px-6 pb-6 pt-4">
        <Plot
          divId="overall-dba-chart"
          data={traces}
          layout={{
            autosize: true,
            margin: { l: 70, r: 24, t: 24, b: 90 },
            xaxis: { ...AXIS_BASE, tickangle: -30, title: { text: 'Segment', font: TITLE_FONT, standoff: 14 } },
            yaxis: {
              ...AXIS_BASE,
              title: { text: 'Overall dBA', font: TITLE_FONT, standoff: 14 },
              ...(yRange ? { range: yRange } : {}),
              ...(yDtick ? { dtick: yDtick } : {}),
            },
            shapes: showLeqLine ? [{ type: 'line', x0: -0.5, x1: rtaFiles.length - 0.5, y0: energyAvg, y1: energyAvg, line: { color: '#EF4444', width: 2, dash: 'dash' } }] : [],
            annotations: showLeqLine ? [{
              x: rtaFiles.length - 0.5,
              y: energyAvg,
              xanchor: 'right',
              yanchor: 'bottom',
              text: `Leq = ${energyAvg.toFixed(2)} dBA`,
              showarrow: false,
              font: { color: '#EF4444', size: 13, family: 'Inter, sans-serif', weight: 'bold' },
              bgcolor: 'rgba(255, 255, 255, 0.85)',
              bordercolor: '#EF4444',
              borderwidth: 1,
              borderpad: 4,
              yshift: -30
            }] : [],
            plot_bgcolor: '#fff',
            paper_bgcolor: '#fff',
            font: FONT_BASE,
          }}
          config={{ responsive: true, displayModeBar: true, toImageButtonOptions: { format: 'png', scale: 2 } }}
          style={{ width: '100%', height: 340 }}
        />
      </div>
    </div>
  );
};

export const EnergyContributionChart: React.FC = () => {
  const { project, setEnergyContributionChartSettings } = useProject();
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);

  const activeFileId = project.rtaFiles.find((f) => f.id === selectedFileId) ? selectedFileId : project.rtaFiles[0]?.id;

  React.useEffect(() => {
    if (activeFileId && activeFileId !== selectedFileId) {
      setSelectedFileId(activeFileId);
    }
  }, [activeFileId, selectedFileId]);

  const file = project.rtaFiles.find((f) => f.id === activeFileId);
  if (!file) return null;

  const saved = project.energyContributionChartSettings;
  const yRange: [number, number] | undefined =
    saved.yMin !== '' && saved.yMax !== '' ? [parseFloat(saved.yMin), parseFloat(saved.yMax)] : undefined;
  const yDtick = saved.yInterval !== '' ? parseFloat(saved.yInterval) : undefined;
  const xMin = saved.xMin !== '' ? parseFloat(saved.xMin) : null;
  const xMax = saved.xMax !== '' ? parseFloat(saved.xMax) : null;
  const xRange: [number, number] | undefined = xMin && xMax ? [Math.log10(xMin), Math.log10(xMax)] : undefined;

  const totalEnergy = file.results.bands.reduce((s, b) => s + b.energy, 0);
  const contributions = file.results.bands.map((b) => ({
    freq: b.centerFreq,
    pct: (b.energy / totalEnergy) * 100,
  }));

  const traces: Plotly.Data[] = [
    {
      x: contributions.map((c) => c.freq),
      y: contributions.map((c) => c.pct),
      type: 'bar',
      marker: { color: contributions.map((c) => c.pct > 15 ? '#EF4444' : c.pct > 8 ? '#F59E0B' : '#3B82F6') },
      name: 'Energy Contribution %',
      text: contributions.map((c) => `${c.pct.toFixed(1)}%`),
      textposition: 'outside',
      cliponaxis: false,
    },
  ];

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200">
      <div className="px-6 pt-5 pb-0 flex items-start justify-between">
        <div>
          <h3 className="text-lg font-semibold mb-2">Energy Contribution by Band</h3>
          <select
            value={file.id}
            onChange={(e) => setSelectedFileId(e.target.value)}
            className="block w-64 text-sm border-slate-300 bg-slate-50 text-slate-700 rounded-md shadow-sm focus:border-blue-500 focus:ring-blue-500 py-1.5 px-3 border"
          >
            {project.rtaFiles.map((f) => (
              <option key={f.id} value={f.id}>
                {stripExt(f.fileName)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-start gap-2">
          <CopyChartButton chartId={`energy-chart-${file.id}`} />
          <AxisSettingsPanel saved={saved} onApply={setEnergyContributionChartSettings} showX={true} />
        </div>
      </div>
      <div className="px-6 pb-6 pt-4">
        <Plot
          divId={`energy-chart-${file.id}`}
          data={traces}
          layout={{
            autosize: true,
            margin: { l: 70, r: 24, t: 16, b: 70 },
            xaxis: {
              ...AXIS_BASE,
              title: { text: 'Center Frequency (Hz)', font: TITLE_FONT, standoff: 14 },
              type: 'log',
              tickmode: 'array',
              tickvals: contributions.map((c) => c.freq),
              ticktext: contributions.map((c) => c.freq.toString()),
              ...(xRange ? { range: xRange } : {}),
            },
            yaxis: {
              ...AXIS_BASE,
              title: { text: 'Energy Contribution (%)', font: TITLE_FONT, standoff: 14 },
              ...(yRange ? { range: yRange } : {}),
              ...(yDtick ? { dtick: yDtick } : {}),
            },
            plot_bgcolor: '#fff',
            paper_bgcolor: '#fff',
            font: FONT_BASE,
          }}
          config={{ responsive: true, displayModeBar: true, toImageButtonOptions: { format: 'png', scale: 2 } }}
          style={{ width: '100%', height: 320 }}
        />
      </div>
    </div>
  );
};

export const TimeSeriesChart: React.FC = () => {
  const { project } = useProject();
  const spl = project.splLogData;
  if (!spl) return null;

  const traces: Plotly.Data[] = [
    {
      x: spl.data.map((d) => d.time),
      y: spl.data.map((d) => d.lzs),
      type: 'scatter', mode: 'lines',
      name: 'LZeq', line: { color: '#3B82F6', width: 1.5 },
    },
    {
      x: spl.data.map((d) => d.time),
      y: spl.data.map((d) => d.lzsMax),
      type: 'scatter', mode: 'lines',
      name: 'LZSMax', line: { color: '#EF4444', width: 1, dash: 'dot' },
    },
  ];

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
      <div className="flex items-start justify-between mb-4">
        <h3 className="text-lg font-semibold">SPL Time Series</h3>
        <CopyChartButton chartId="timeseries-chart" />
      </div>
      <Plot
        divId="timeseries-chart"
        data={traces}
        layout={{
          autosize: true,
          margin: { l: 70, r: 24, t: 16, b: 70 },
          xaxis: { ...AXIS_BASE, title: { text: 'Time (s)', font: TITLE_FONT, standoff: 14 } },
          yaxis: { ...AXIS_BASE, title: { text: 'SPL (dB)', font: TITLE_FONT, standoff: 14 } },
          legend: { ...LEGEND_BASE, orientation: 'h', y: -0.28 },
          plot_bgcolor: '#fff',
          paper_bgcolor: '#fff',
          font: FONT_BASE,
        }}
        config={{ responsive: true, displayModeBar: true, toImageButtonOptions: { format: 'png', scale: 2 } }}
        style={{ width: '100%', height: 320 }}
      />
    </div>
  );
};


// Per-file dynamic results table with file selector and remove button
export const PerFileResultsTable: React.FC = () => {
  const { project, removeRTAFile, generateAverageFile } = useProject();
  const { rtaFiles } = project;
  const [selectedId, setSelectedId] = useState<string>(() => rtaFiles[0]?.id ?? '');

  React.useEffect(() => {
    if (!rtaFiles.find((f) => f.id === selectedId) && rtaFiles.length > 0) {
      setSelectedId(rtaFiles[0].id);
    }
  }, [rtaFiles, selectedId]);

  if (rtaFiles.length === 0) return null;

  const file = rtaFiles.find((f) => f.id === selectedId);
  if (!file) return null;

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      {/* Header with file selector */}
      <div className="p-4 border-b border-slate-100 bg-slate-50 flex flex-wrap items-center gap-3 justify-between">
        <h3 className="text-lg font-semibold">Band-Level Results</h3>
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="border border-slate-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          >
            {rtaFiles.map((f, i) => (
              <option key={f.id} value={f.id}>
                {i + 1}. {stripExt(f.fileName)}
              </option>
            ))}
          </select>
          <button
            onClick={() => {
              const fileContent = exportRTA(file);
              const blob = new Blob([fileContent], { type: 'text/plain' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = file.fileName;
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="flex items-center gap-1 px-3 py-1.5 text-sm text-slate-600 border border-slate-300 rounded-md hover:bg-slate-100 transition-colors"
          >
            <Download size={14} />
            Export
          </button>
          <button
            onClick={() => removeRTAFile(selectedId)}
            className="flex items-center gap-1 px-3 py-1.5 text-sm text-red-600 border border-red-200 rounded-md hover:bg-red-50 transition-colors"
          >
            <X size={14} />
            Remove
          </button>
        </div>
      </div>

      <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
        <span className="text-sm text-slate-500">Need a unified comparison? You can synthesize an energy-averaged spectrum of all current files.</span>
        <button
          onClick={() => {
            generateAverageFile();
          }}
          className="flex items-center gap-2 px-4 py-2 text-sm text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors shadow-sm"
        >
          <Calculator size={16} />
          Generate Average File
        </button>
      </div>

      {/* File list tags */}
      <div className="px-4 py-2 flex flex-wrap gap-2 border-b border-slate-100 bg-white">
        {rtaFiles.map((f, i) => (
          <span
            key={f.id}
            onClick={() => setSelectedId(f.id)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${f.id === selectedId
              ? 'text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            style={f.id === selectedId ? { backgroundColor: TRACE_COLORS[i % TRACE_COLORS.length] } : {}}
          >
            <span
              className="w-2 h-2 rounded-full inline-block"
              style={{ backgroundColor: TRACE_COLORS[i % TRACE_COLORS.length] }}
            />
            {stripExt(f.fileName)}
          </span>
        ))}
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-100 text-slate-600">
              <th className="p-3 border-b border-slate-200">Center Freq (Hz)</th>
              <th className="p-3 border-b border-slate-200">Unweighted SPL (dB)</th>
              <th className="p-3 border-b border-slate-200">A-Weighting (dB)</th>
              <th className="p-3 border-b border-slate-200 font-semibold text-blue-700">A-Weighted SPL (dBA)</th>
            </tr>
          </thead>
          <tbody>
            {file.results.bands.map((band) => (
              <tr key={band.centerFreq} className="hover:bg-slate-50 border-b border-slate-100">
                <td className="p-3 font-mono">{band.centerFreq}</td>
                <td className="p-3 text-slate-600">{band.unweightedSPL.toFixed(2)}</td>
                <td className="p-3 text-slate-600">{band.aWeighting.toFixed(2)}</td>
                <td className="p-3 font-semibold text-blue-700">{band.aWeightedSPL.toFixed(2)}</td>
              </tr>
            ))}
            <tr className="bg-blue-50 font-bold text-blue-900">
              <td className="p-3">Overall</td>
              <td className="p-3 text-slate-400">—</td>
              <td className="p-3 text-slate-400">—</td>
              <td className="p-3 text-xl">{file.results.overallDbA.toFixed(2)} dBA</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};
