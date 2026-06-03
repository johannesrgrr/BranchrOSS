"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Loader2, Send, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { HAS_MULTIPLE_MODELS, MODELS, modelLabel } from "@/lib/models";
import { shouldSubmitPrompt } from "@/lib/keyboard";
import type { ExchangeNode } from "@/lib/types";

type NodeDetailPanelProps = {
  activeNode: ExchangeNode | null;
  selectedNodes: ExchangeNode[];
  width: number;
  model: string;
  onResizeStart: (event: React.MouseEvent<HTMLDivElement>) => void;
  onClose: () => void;
  onModelChange: (model: string) => void;
  onCreateNode: (prompt: string) => Promise<void>;
};

export type PendingExchange = {
  user_prompt: string;
  model: string;
};

export function NodeDetailPanel({
  activeNode,
  selectedNodes,
  width,
  model,
  onResizeStart,
  onClose,
  onModelChange,
  onCreateNode,
}: NodeDetailPanelProps) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const detailScrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const pendingExchange = activeNode?.is_pending
    ? { user_prompt: activeNode.user_prompt, model: activeNode.model }
    : null;
  const isPending = Boolean(pendingExchange);
  const isMultiPreview = selectedNodes.length > 1 && !isPending;
  const detailContextKey = pendingExchange
    ? `pending:${pendingExchange.user_prompt}`
    : isMultiPreview
    ? selectedNodes.map((node) => node.id).join("|")
    : activeNode?.id ?? "empty";
  const placeholder = activeNode
    ? activeNode.is_pending
      ? "Ask a new root while this branch finishes"
      : `Continue from "${truncateText(firstLine(activeNode.user_prompt), 42)}"`
    : "Ask the first question";
  const contextNodes = useMemo(
    () => (isMultiPreview ? selectedNodes : activeNode ? [activeNode] : []),
    [activeNode, isMultiPreview, selectedNodes],
  );

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }

    textarea.style.height = "0px";
    const maxHeight = 100;
    const nextHeight = Math.min(textarea.scrollHeight, maxHeight);
    textarea.style.height = `${Math.max(40, nextHeight)}px`;
    textarea.style.overflowY = textarea.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [draft]);

  useEffect(() => {
    detailScrollRef.current?.scrollTo({ top: 0 });
  }, [detailContextKey]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitDraft();
  }

  async function submitDraft() {
    if (!draft.trim()) {
      return;
    }

    const prompt = draft.trim();
    setDraft("");
    setError(null);
    try {
      await onCreateNode(prompt);
    } catch (submitError) {
      setDraft(prompt);
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not create node.",
      );
    }
  }

  return (
    <aside
      style={{ width }}
      className="relative flex h-full min-h-0 shrink-0 flex-col overflow-hidden border-l border-black/[0.06] bg-white/88 text-[#070707] shadow-[-18px_0_70px_rgba(7,7,7,0.06)] backdrop-blur-xl"
    >
      <div
        onMouseDown={onResizeStart}
        className="absolute left-0 top-0 z-20 h-full w-1 cursor-col-resize bg-transparent hover:bg-black/20"
        aria-hidden="true"
      />
      <div className="shrink-0 border-b border-black/[0.06] px-5 py-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-black/38">
            {isMultiPreview ? "Context preview" : "Exchange"}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-black/[0.08] text-black/58 hover:bg-black/[0.05] hover:text-black"
            aria-label="Hide detail panel"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        ref={detailScrollRef}
        className="min-h-0 flex-1 overflow-y-auto px-5 pb-52 pt-5"
      >
        {pendingExchange ? (
          <PendingExchangePreview pendingExchange={pendingExchange} />
        ) : contextNodes.length === 0 ? (
          <div className="flex h-full flex-col justify-center">
            <h1 className="text-4xl font-black leading-[0.95] tracking-[-0.04em]">
              Start with a prompt.
            </h1>
            <p className="mt-4 text-sm leading-6 text-black/52">
              Your first AI response becomes the root node of this project.
            </p>
          </div>
        ) : isMultiPreview ? (
          <div className="space-y-5">
            <div>
              <h1 className="text-2xl font-black leading-tight tracking-[-0.03em]">
                {selectedNodes.length} selected exchanges
              </h1>
              <p className="mt-2 text-sm leading-6 text-black/52">
                Preview only. New nodes still continue from the active path.
              </p>
            </div>
            {selectedNodes.map((node) => (
              <ExchangePreview key={node.id} node={node} compact />
            ))}
          </div>
        ) : (
          activeNode ? (
            <ExchangePreview node={activeNode} />
          ) : null
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="absolute bottom-4 left-4 right-4 rounded-[0.8rem] border border-black/[0.08] bg-white p-2 shadow-[0_24px_80px_rgba(7,7,7,0.14)]"
      >
        {error ? (
          <p className="mb-3 rounded-[0.7rem] border border-ember-500/30 bg-ember-400/10 px-3 py-2 text-sm text-ember-500">
            {error}
          </p>
        ) : null}
        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (shouldSubmitPrompt(event)) {
                event.preventDefault();
                void submitDraft();
              }
            }}
            rows={1}
            placeholder={placeholder}
            title={placeholder}
            className="max-h-[100px] min-h-10 flex-1 resize-none rounded-[0.7rem] border border-black/[0.06] bg-[#f8f8f6] px-3 py-2.5 text-[13px] leading-5 outline-none placeholder:truncate placeholder:text-black/35 focus:border-black/14"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#070707] text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-50"
            aria-label="Send prompt"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {HAS_MULTIPLE_MODELS ? (
          <div className="mt-2 flex items-center gap-2 rounded-full border border-black/[0.06] bg-[#f3f3f1] px-3 py-2">
            <span className="shrink-0 text-xs font-semibold uppercase tracking-[0.14em] text-black/35">
              Model
            </span>
            <select
              value={model}
              onChange={(event) => onModelChange(event.target.value)}
              className="min-w-0 flex-1 bg-transparent text-sm font-medium text-black/72 outline-none ring-black/20 focus:ring-2"
            >
              {MODELS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </form>
    </aside>
  );
}

function PendingExchangePreview({
  pendingExchange,
}: {
  pendingExchange: PendingExchange;
}) {
  return (
    <article>
      <h1 className="text-4xl font-black leading-[0.95] tracking-[-0.04em]">
        {pendingExchange.user_prompt}
      </h1>
      {HAS_MULTIPLE_MODELS ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="rounded-full border border-black/[0.08] bg-[#e8e8e4] px-3 py-1.5 text-xs font-semibold text-black/64">
            {modelLabel(pendingExchange.model)}
          </span>
        </div>
      ) : null}
      <div className="mt-6 rounded-[0.8rem] border border-black/[0.06] bg-[#f8f8f6] p-4">
        <div className="flex items-center gap-3 text-sm font-medium text-black/62">
          <Loader2 className="h-4 w-4 animate-spin text-[#24b880]" aria-hidden="true" />
          Generating response
        </div>
        <div className="mt-4 space-y-2">
          <div className="h-3 w-11/12 animate-pulse rounded-full bg-black/10" />
          <div className="h-3 w-8/12 animate-pulse rounded-full bg-black/8" />
          <div className="h-3 w-10/12 animate-pulse rounded-full bg-black/8" />
        </div>
      </div>
    </article>
  );
}

function ExchangePreview({
  node,
  compact = false,
}: {
  node: ExchangeNode;
  compact?: boolean;
}) {
  return (
    <article className={compact ? "rounded-[0.8rem] bg-[#f8f8f6] p-4" : ""}>
      <h1
        className={
          compact
            ? "text-lg font-black leading-snug tracking-[-0.02em]"
            : "text-4xl font-black leading-[0.95] tracking-[-0.04em]"
        }
      >
        {node.user_prompt}
      </h1>
      {HAS_MULTIPLE_MODELS ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="rounded-full border border-black/[0.08] bg-[#e8e8e4] px-3 py-1.5 text-xs font-semibold text-black/64">
            {modelLabel(node.model)}
          </span>
        </div>
      ) : null}
      <div className="branchr-markdown branchr-markdown-light mt-5 text-sm leading-7 text-black/68">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>
          {node.assistant_response}
        </ReactMarkdown>
      </div>
    </article>
  );
}

function firstLine(value: string) {
  return value.split("\n").find(Boolean)?.trim() || "this node";
}

function truncateText(value: string, maxLength: number) {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, Math.max(0, maxLength - 3)).trimEnd()}...`;
}
