import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Cpu,
  Eye,
  Loader2,
  RotateCcw,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { QualityAuditResponse, runQualityAudit } from '../engine/aiService';
import {
  formatActiveAiLabel,
  loadLocalAiConfig,
  subscribeLocalAiConfig,
} from '../engine/localAiConfig';

interface QualityEnginePanelProps {
  sceneTitle: string;
  code: string;
  duration: number;
  stylePresetName: string;
  onApplyMakeover: (upgradedCode: string) => void;
  onPreviewCode?: (previewCode: string | null) => void;
  onOpenLocalAi?: () => void;
}

const FOCUS_AREAS = [
  { id: 'full', label: 'Full Audit' },
  { id: 'composition', label: 'Composition' },
  { id: 'typography', label: 'Typography' },
  { id: 'pacing', label: 'Pacing' },
  { id: 'motion', label: 'Motion' },
  { id: 'color', label: 'Color' },
];

export const QualityEnginePanel: React.FC<QualityEnginePanelProps> = ({
  sceneTitle,
  code,
  duration,
  stylePresetName,
  onApplyMakeover,
  onPreviewCode,
  onOpenLocalAi,
}) => {
  const [aiCfg, setAiCfg] = useState(() => loadLocalAiConfig());
  React.useEffect(() => subscribeLocalAiConfig(setAiCfg), []);
  const [focusArea, setFocusArea] = useState('full');
  const [auditing, setAuditing] = useState(false);
  const [report, setReport] = useState<QualityAuditResponse | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [applied, setApplied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRunAudit = async (area = focusArea) => {
    setError(null);
    setApplied(false);
    setPreviewing(false);
    onPreviewCode?.(null);
    setAuditing(true);
    try {
      const res = await runQualityAudit({
        code,
        sceneTitle,
        duration,
        stylePreset: stylePresetName,
        focusArea: area,
      });
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Quality audit failed.');
    } finally {
      setAuditing(false);
    }
  };

  const handleTogglePreview = () => {
    if (!report?.makeoverCode) return;
    if (previewing) {
      setPreviewing(false);
      onPreviewCode?.(null);
    } else {
      setPreviewing(true);
      onPreviewCode?.(report.makeoverCode);
    }
  };

  const handleAcceptMakeover = () => {
    if (!report?.makeoverCode) return;
    setPreviewing(false);
    onPreviewCode?.(null);
    onApplyMakeover(report.makeoverCode);
    setApplied(true);
  };

  return (
    <div className="flex flex-col gap-3.5 p-3.5">
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-100">Cinematic Quality Engine</div>
          {onOpenLocalAi && (
            <button
              type="button"
              onClick={onOpenLocalAi}
              className="inline-flex items-center gap-1 text-[10.5px] font-medium text-cyan-400 hover:text-cyan-300"
            >
              <Cpu className="h-3 w-3" />
              <span>{formatActiveAiLabel(aiCfg)}</span>
            </button>
          )}
        </div>
        <p className="text-[11px] leading-relaxed text-slate-400">
          Inspects composition, typography, spacing, pacing, and motion polish — then builds a
          non-destructive One-Click Makeover you can preview before accepting.
        </p>
      </div>

      {/* Focus Area Selector */}
      <div className="flex flex-wrap gap-1.5">
        {FOCUS_AREAS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFocusArea(f.id)}
            className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              focusArea === f.id
                ? 'border-[#7C6BFF] bg-[#7C6BFF]/15 text-white'
                : 'border-slate-800 bg-[#090D16] text-slate-400 hover:border-slate-700 hover:text-slate-200'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <button
        type="button"
        disabled={auditing}
        onClick={() => handleRunAudit(focusArea)}
        className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[#7C6BFF] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#9182FF] disabled:opacity-50"
      >
        {auditing ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Analyzing Scene Quality…</span>
          </>
        ) : (
          <>
            <Sparkles className="h-3.5 w-3.5" />
            <span>Analyze &amp; Prepare Makeover</span>
          </>
        )}
      </button>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
          <span>{error}</span>
        </div>
      )}

      {report && (
        <div className="flex flex-col gap-3">
          {/* Score Card */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#090D16] p-3.5">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-400">Director Quality Score</div>
              <div className="mt-0.5 text-xs leading-snug text-slate-200">{report.headline}</div>
            </div>
            <div className="flex flex-col items-end shrink-0">
              <span
                className={`font-display text-2xl font-bold tabular-nums ${
                  report.overallScore >= 82
                    ? 'text-[#83C167]'
                    : report.overallScore >= 65
                      ? 'text-[#F7D96F]'
                      : 'text-rose-400'
                }`}
              >
                {report.overallScore}
              </span>
              <span className="font-mono text-[10px] text-slate-500">/ 100</span>
            </div>
          </div>

          {/* Checklist */}
          <div className="flex max-h-[250px] flex-col gap-2 overflow-y-auto pr-1">
            {(Array.isArray(report.checks) ? report.checks : []).map((item, idx) => (
              <div
                key={`${item.category}-${idx}`}
                className="flex flex-col gap-1 rounded-lg border border-slate-800/80 bg-[#080C15] p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">{item.category}</span>
                  {item.status === 'strong' ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#83C167]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Strong
                    </span>
                  ) : item.status === 'warning' ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#F7D96F]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Refine
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-400">
                      <AlertCircle className="h-3.5 w-3.5" />
                      Fix
                    </span>
                  )}
                </div>
                <p className="text-[11px] leading-relaxed text-slate-400">{item.finding}</p>
                <p className="text-[11px] leading-relaxed text-[#9CDCEB]">{item.recommendation}</p>
              </div>
            ))}
          </div>

          {/* One-Click Cinematic Makeover Card */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-[#7C6BFF]/40 bg-[#17142A] p-3.5">
            <div className="flex items-center gap-2">
              <Wand2 className="h-4 w-4 text-[#B9A3FF]" />
              <span className="text-xs font-semibold text-white">One-Click Cinematic Makeover</span>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-300">{report.makeoverSummary}</p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePreview}
                className={`inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition-colors ${
                  previewing
                    ? 'border-[#58C4DD] bg-[#58C4DD]/15 text-[#9CDCEB]'
                    : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-600'
                }`}
              >
                {previewing ? (
                  <>
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Stop Preview</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    <span>Preview Live</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleAcceptMakeover}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#58C4DD] text-xs font-semibold text-slate-950 transition-colors hover:bg-[#9CDCEB]"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{applied ? 'Applied' : 'Accept Makeover'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
