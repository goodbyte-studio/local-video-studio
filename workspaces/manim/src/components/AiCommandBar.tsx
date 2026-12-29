import React, { useEffect, useState } from 'react';
import { AlertCircle, Check, Cpu, Loader2, Sparkles, Wand2, X } from 'lucide-react';
import { AiCommandResponse, runAiCommand } from '../engine/aiService';
import {
  formatActiveAiLabel,
  loadLocalAiConfig,
  subscribeLocalAiConfig,
} from '../engine/localAiConfig';

interface AiCommandBarProps {
  code: string;
  errors: string[];
  stylePresetName: string;
  availableAssets: string[];
  onPreviewCode: (code: string | null) => void;
  onAcceptCode: (code: string) => void;
  onOpenLocalAi?: () => void;
}

const QUICK_COMMANDS = [
  'Make this scene more cinematic with smoother reveals and highlights',
  'Improve layout spacing and typography hierarchy so nothing overlaps',
  'Add a visual highlight effect using Indicate and Circumscribe',
  'Extend this scene with a concise animated key takeaway at the end',
];

export const AiCommandBar: React.FC<AiCommandBarProps> = ({
  code,
  errors,
  stylePresetName,
  availableAssets,
  onPreviewCode,
  onAcceptCode,
  onOpenLocalAi,
}) => {
  const [command, setCommand] = useState('');
  const [running, setRunning] = useState(false);
  const [pending, setPending] = useState<AiCommandResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aiCfg, setAiCfg] = useState(() => loadLocalAiConfig());

  useEffect(() => subscribeLocalAiConfig(setAiCfg), []);

  const executeCommand = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    setError(null);
    setRunning(true);
    try {
      const res = await runAiCommand({
        command: trimmed,
        code,
        errors,
        stylePreset: stylePresetName,
        availableAssets,
      });
      setPending(res);
      onPreviewCode(res.updatedCode);
      setCommand('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI command failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleAccept = () => {
    if (!pending) return;
    const nextCode = pending.updatedCode;
    setPending(null);
    onPreviewCode(null);
    onAcceptCode(nextCode);
  };

  const handleDiscard = () => {
    setPending(null);
    onPreviewCode(null);
  };

  return (
    <div className="flex shrink-0 flex-col gap-1.5 rounded-xl border border-slate-800/90 bg-[#101521] p-2.5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          executeCommand(command);
        }}
        className="flex items-center gap-2"
      >
        <div className="relative min-w-0 flex-1">
          <Sparkles className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#A78BFA]" />
          <input
            type="text"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            disabled={running}
            placeholder='AI Command: e.g. "Make this more cinematic", "Fix overlapping text", "Add a 3D robot"...'
            className="h-9 w-full rounded-lg border border-slate-800 bg-[#070A12] pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#7C6BFF] focus:outline-none"
          />
        </div>

        {onOpenLocalAi && (
          <button
            type="button"
            onClick={onOpenLocalAi}
            title="Configure Ollama, LM Studio, or Cloud Gemini"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 text-[11px] font-medium text-cyan-300 transition-colors hover:border-cyan-500/60 hover:text-white whitespace-nowrap shrink-0"
          >
            <Cpu className="h-3.5 w-3.5" />
            <span className="max-w-[130px] truncate">{formatActiveAiLabel(aiCfg)}</span>
          </button>
        )}

        <button
          type="submit"
          disabled={running || !command.trim()}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#7C6BFF] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#9182FF] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {running ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Directing…</span>
            </>
          ) : (
            <>
              <Wand2 className="h-3.5 w-3.5" />
              <span>Run AI</span>
            </>
          )}
        </button>
      </form>

      {/* Quick Command Suggestions */}
      {!pending && (
        <div className="flex flex-wrap items-center gap-1.5">
          {errors.length > 0 && (
            <button
              type="button"
              disabled={running}
              onClick={() =>
                executeCommand(
                  'Fix all script compilation diagnostics cleanly while preserving the visual design.'
                )
              }
              className="rounded-md border border-rose-500/40 bg-rose-950/30 px-2.5 py-0.5 text-[11px] font-medium text-rose-200 transition-colors hover:bg-rose-950/60"
            >
              AI Fix {errors.length} Error{errors.length > 1 ? 's' : ''}
            </button>
          )}
          {QUICK_COMMANDS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={running}
              onClick={() => executeCommand(q)}
              className="rounded-md border border-slate-800 bg-slate-950 px-2 py-0.5 text-[11px] text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-100"
            >
              {q.length > 42 ? `${q.slice(0, 42)}…` : q}
            </button>
          ))}
        </div>
      )}

      {/* Pending Preview Review Banner */}
      {pending && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#7C6BFF]/50 bg-[#17142A] px-3 py-2">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-white">
              Previewing AI Edit{pending.engineUsed ? ` (${pending.engineUsed})` : ''}:{' '}
              <span className="font-normal text-slate-300">{pending.summary}</span>
            </div>
            {pending.changes.length > 0 && (
              <div className="mt-0.5 truncate text-[11px] text-slate-400">
                {pending.changes.join(' · ')}
              </div>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleDiscard}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 text-xs font-medium text-slate-300 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              <span>Discard</span>
            </button>
            <button
              type="button"
              onClick={handleAccept}
              className="inline-flex h-7 items-center gap-1 rounded-md bg-[#58C4DD] px-3 text-xs font-semibold text-slate-950 hover:bg-[#9CDCEB]"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Accept</span>
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-1.5 text-xs text-red-300">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
};
