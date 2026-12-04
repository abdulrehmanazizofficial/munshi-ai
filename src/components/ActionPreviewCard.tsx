import React, { useState } from 'react';
import { User, Check, Edit2, Loader2, AlertCircle, Clock, XCircle, Cpu, ChevronDown, ChevronUp } from 'lucide-react';
import { InterpretedAction, ExecutionEvent, ClarificationOption } from '../types';

interface ActionPreviewCardProps {
  action: InterpretedAction | null;
  activityEvents: ExecutionEvent[];
  onConfirm: () => void;
  onEdit: () => void;
  onCancel?: () => void;
  onSelectClarification?: (option: ClarificationOption) => void;
  isExecuting: boolean;
  executionError: string | null;
  successMessage: string | null;
  language?: 'en' | 'ur';
}

export const ActionPreviewCard: React.FC<ActionPreviewCardProps> = ({
  action,
  activityEvents,
  onConfirm,
  onEdit,
  onCancel,
  onSelectClarification,
  isExecuting,
  executionError,
  successMessage,
  language = 'en'
}) => {
  const isUrdu = language === 'ur';
  const [showSteps, setShowSteps] = useState(false);
  const [showAgentTrace, setShowAgentTrace] = useState(false);

  if (!action && !executionError && !successMessage) {
    return (
      <div className="rounded-2xl border border-[#1a3a2a] bg-[#111f18] p-5 text-center shadow-lg">
        <p className="font-bold text-white">Ready for your first transaction</p>
        <p className="mt-1 text-sm text-gray-400">Type a command above, for example: “2 kilo cheeni cash mein de do”.</p>
      </div>
    );
  }

  const userText = action?.rawInput || 'No pending command';
  const munshiText = isUrdu
    ? (action?.confirmationTextUrdu || 'کوئی کارروائی زیرِ التوا نہیں ہے')
    : (action?.confirmationText || 'No action is pending.');

  const showActionButtons = !action || action.needsConfirmation !== false;

  const renderStatusBadge = (status: ExecutionEvent['status']) => {
    switch (status) {
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/20">
            <Check className="w-3 h-3" />
            مکمل
          </span>
        );
      case 'running':
      case 'processing':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/25">
            <Loader2 className="w-3 h-3 animate-spin" />
            جاری
          </span>
        );
      case 'waiting_for_confirmation':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-400 border border-blue-500/25">
            <Clock className="w-3 h-3" />
            تصدیق درکار
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-500/15 text-red-400 border border-red-500/25">
            <XCircle className="w-3 h-3" />
            ناکام
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-500/15 text-gray-400 border border-gray-500/20">
            منسوخ
          </span>
        );
    }
  };

  return (
    <div className="bg-[#111f18] rounded-2xl p-5 border border-[#1a3a2a] shadow-lg space-y-4">
      {/* 1. User Voice/Input Bubble */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 flex items-center justify-center shrink-0">
          <User className="w-5 h-5 text-emerald-400" />
        </div>
        <div className="bg-[#0d1a14] px-5 py-2.5 rounded-full border border-[#1a3a2a] text-sm font-medium text-gray-200">
          {userText}
        </div>
      </div>

      {/* 2. Munshi AI Response Bubble with Confirm & Edit buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-3">
          {/* Munshi Logo Avatar */}
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center shrink-0 border border-emerald-500/30 shadow-[0_0_12px_rgba(16,185,129,0.15)]">
            <svg
              className="w-6 h-6"
              viewBox="0 0 40 40"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M8 12L20 5L32 12V28L20 35L8 28V12Z"
                stroke="#10b981"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M13 15V26M13 15L20 23L27 15M27 15V26"
                stroke="#34d399"
                strokeWidth="2.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          {/* Munshi Prompt Bubble */}
          <div className="bg-[#0d1a14] px-5 py-2.5 rounded-full border border-[#1a3a2a] text-sm font-medium text-white">
            {isExecuting ? (
              <div className="flex items-center gap-2 text-gray-300">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                <span>{isUrdu ? 'عملدرآمد جاری ہے...' : 'Amaldaramad jaari hai...'}</span>
              </div>
            ) : successMessage ? (
              <span className="text-emerald-400 font-semibold flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-400 stroke-[2.5]" />
                {successMessage}
              </span>
            ) : (
              <span>{munshiText}</span>
            )}
          </div>
        </div>

        {/* Action Buttons: Confirm & Edit */}
        {showActionButtons && (
          <div className="flex items-center gap-2 self-end sm:self-center ml-12 sm:ml-0">
            <button
              onClick={onConfirm}
              disabled={isExecuting || Boolean(successMessage)}
              className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-emerald-400 to-green-400 hover:from-emerald-300 hover:to-green-300 disabled:opacity-45 disabled:cursor-not-allowed text-[#052315] rounded-xl text-sm font-bold shadow-[0_0_16px_rgba(16,185,129,0.25)] transition active:scale-95"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>{isUrdu ? 'تصدیق' : 'Confirm'}</span>
            </button>

            {action?.intent !== 'RESTOCK' && action?.intent !== 'CUSTOMER_PAYMENT' && (
              <button
                onClick={onEdit}
                disabled={isExecuting || Boolean(successMessage)}
                className="flex items-center gap-2 px-4 py-2.5 bg-[#0d1a14] hover:bg-[#162b1f] disabled:opacity-45 disabled:cursor-not-allowed text-gray-200 border border-[#1a3a2a] rounded-xl text-sm font-semibold transition active:scale-95"
              >
                <Edit2 className="w-4 h-4 text-emerald-400" />
                <span>{isUrdu ? 'تبدیل کریں' : 'Edit'}</span>
              </button>
            )}

            {onCancel && !successMessage && (
              <button
                onClick={onCancel}
                disabled={isExecuting}
                className="flex items-center gap-1.5 px-3.5 py-2.5 bg-[#0d1a14] hover:bg-red-500/15 disabled:opacity-45 disabled:cursor-not-allowed text-gray-400 hover:text-red-300 border border-[#1a3a2a] hover:border-red-500/30 rounded-xl text-sm font-semibold transition active:scale-95"
                title={isUrdu ? 'منسوخ کریں' : 'Cancel transaction'}
              >
                <XCircle className="w-4 h-4" />
                <span>{isUrdu ? 'منسوخ' : 'Cancel'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Clarification Options when product or customer is ambiguous */}
      {action?.needsClarification && action.clarificationOptions && action.clarificationOptions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pl-12 pt-1">
          {action.clarificationOptions.map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelectClarification?.(opt)}
              className="px-3.5 py-1.5 bg-[#0d1a14] hover:bg-emerald-500/15 border border-[#1a3a2a] hover:border-emerald-500/40 text-emerald-400 rounded-full text-xs font-semibold transition"
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {/* Real-time Execution Activity Trace (collapsible & compact) */}
      {activityEvents.length > 0 && (() => {
        const latestEvent = activityEvents[activityEvents.length - 1];
        return (
          <div className="pt-3 border-t border-[#1a3a2a]">
            <button
              type="button"
              onClick={() => setShowSteps(prev => !prev)}
              className="flex items-center justify-between w-full gap-2 px-3 py-2 bg-[#0d1a14]/80 hover:bg-[#0d1a14] rounded-xl border border-[#1a3a2a] text-xs transition focus:outline-none"
            >
              <div className="flex items-center gap-2 min-w-0">
                {renderStatusBadge(latestEvent.status)}
                <span className="font-medium text-gray-200 truncate" dir="rtl">
                  {latestEvent.messageUrdu}
                </span>
                <span className="text-[10px] text-gray-500 shrink-0">
                  ({activityEvents.length} {isUrdu ? 'مراحل' : 'steps'})
                </span>
              </div>
              <div className="flex items-center gap-1 text-emerald-400 shrink-0">
                <span className="text-[11px] font-semibold">
                  {showSteps ? (isUrdu ? 'چھپائیں' : 'Hide') : (isUrdu ? 'تفصیل' : 'Steps')}
                </span>
                {showSteps ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </div>
            </button>

            {showSteps && (
              <div className="mt-1.5 max-h-40 overflow-y-auto space-y-1 pr-0.5">
                {activityEvents.map(evt => (
                  <div
                    key={evt.id}
                    className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 bg-[#0d1a14]/80 rounded-lg border border-[#1a3a2a]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {renderStatusBadge(evt.status)}
                      <span className="font-medium text-gray-200 truncate" dir="rtl">
                        {evt.messageUrdu}
                      </span>
                    </div>
                    <span className="text-[10px] text-gray-500 shrink-0">
                      {new Date(evt.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit'
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* Error state if transaction fails */}
      {executionError && (
        <div className="mt-2 p-3 bg-red-500/10 border border-red-500/25 text-red-400 text-xs rounded-xl flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
          <span>{executionError}</span>
        </div>
      )}

      {/* Collapsible Agent Architecture & Tool Call Trace */}
      {action && (action.modelUsed || (action.toolCalls && action.toolCalls.length > 0)) && (
        <div className="pt-2 border-t border-[#1a3a2a]">
          <button
            type="button"
            onClick={() => setShowAgentTrace(prev => !prev)}
            className="flex items-center justify-between w-full text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 py-1 transition focus:outline-none"
          >
            <span className="flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5" />
              <span>
                {isUrdu ? 'ایجنٹ اور ٹول کال تفصیلات' : 'Agent & Tool Trace'}
                {action.modelUsed ? ` • ${action.modelUsed}` : ''}
                {action.toolCalls && action.toolCalls.length > 0
                  ? ` (${action.toolCalls.length} tools)`
                  : ''}
              </span>
            </span>
            {showAgentTrace ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          {showAgentTrace && (
            <div className="mt-2 max-h-36 overflow-y-auto space-y-1.5 text-[11px] pr-0.5">
              {action.toolCalls && action.toolCalls.length > 0 ? (
                action.toolCalls.map((tc, idx) => (
                  <div
                    key={`${tc.toolName}-${idx}`}
                    className="p-2 bg-[#0d1a14] rounded-xl border border-[#1a3a2a] flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-gray-200">{tc.toolName}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          tc.status === 'success'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-red-500/15 text-red-400'
                        }`}
                      >
                        {tc.status === 'success' ? 'OK' : 'ERR'}
                      </span>
                    </div>
                    <div className="text-gray-400 truncate">
                      {tc.resultSummary}
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-2 bg-[#0d1a14] rounded-xl border border-[#1a3a2a] text-gray-400">
                  {isUrdu ? 'ماڈل:' : 'Model:'} <span className="font-mono text-gray-200">{action.modelUsed}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
