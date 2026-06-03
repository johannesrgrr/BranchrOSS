"use client";

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { Loader2, Plus, Send, Sprout, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { shouldSubmitPrompt } from "@/lib/keyboard";
import { HAS_MULTIPLE_MODELS, modelLabel } from "@/lib/models";
import type { ExchangeNode } from "@/lib/types";

export type ExchangeNodeData = {
  node: ExchangeNode;
  active: boolean;
  pathActive: boolean;
  root: boolean;
  connectionCount: number;
  canDelete: boolean;
  onCreateChild: (node: ExchangeNode, prompt: string) => Promise<void>;
  onDeleteNode: (node: ExchangeNode) => void;
} & Record<string, unknown>;

export type ExchangeFlowNode = Node<ExchangeNodeData, "exchange">;

export function ExchangeNodeCard({ data, dragging }: NodeProps) {
  const nodeData = data as ExchangeNodeData;
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const promptTitle = firstLine(nodeData.node.user_prompt);
  const assistantPreview = markdownPreviewText(nodeData.node.assistant_response);
  const weight = Math.min(nodeData.connectionCount, 4);
  const width = 292 + weight * 18 + (nodeData.root ? 10 : 0);
  const minHeight = 148 + weight * 10 + (nodeData.root ? 8 : 0);
  const isPending = Boolean(nodeData.node.is_pending);
  const isOpen = nodeData.active;
  const isMoving = dragging && !isOpen;

  useEffect(() => {
    if (composerOpen) {
      inputRef.current?.focus();
    }
  }, [composerOpen]);

  async function submitDraft() {
    const prompt = draft.trim();
    if (!prompt || submitting) {
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await nodeData.onCreateChild(nodeData.node, prompt);
      setDraft("");
      setComposerOpen(false);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not create node.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      style={{ width, minHeight }}
      className={`group relative rounded-[0.8rem] border p-5 text-left backdrop-blur-xl transition duration-200 ${
        isOpen
          ? "border-black bg-[#070707] text-white shadow-[0_24px_70px_rgba(7,7,7,0.22)]"
          : isPending
            ? "border-[#24b880]/38 bg-white/94 text-[#070707] shadow-[0_18px_54px_rgba(7,7,7,0.08)]"
          : isMoving
            ? "border-black/22 bg-white/94 text-[#070707] shadow-[0_16px_44px_rgba(7,7,7,0.12)]"
          : nodeData.pathActive
            ? "border-black/14 bg-white text-[#070707] shadow-[0_18px_54px_rgba(7,7,7,0.08)]"
            : nodeData.root
              ? "border-black/18 bg-white text-[#070707] shadow-[0_0_0_1px_rgba(7,7,7,0.04),0_20px_56px_rgba(7,7,7,0.08)] hover:-translate-y-0.5 hover:border-black/26"
              : "border-black/[0.06] bg-white/92 text-[#070707] shadow-[0_16px_48px_rgba(7,7,7,0.06)] hover:-translate-y-0.5 hover:border-black/12 hover:bg-white"
      }`}
    >
      {nodeData.root ? (
        <div
          className={`pointer-events-none absolute -inset-3 rounded-[1.1rem] border-2 shadow-[0_0_0_6px_rgba(7,7,7,0.035),0_24px_80px_rgba(7,7,7,0.12)] ${
            isOpen
              ? "border-black/24"
              : isMoving
                ? "border-black/22"
              : "border-black/18"
          }`}
          aria-hidden="true"
        />
      ) : null}
      <NodeHandles />
      {nodeData.root ? (
        <div className="mb-4 flex items-center gap-2">
          <span
            className={`flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] ${
              isOpen
                ? "bg-white/12 text-white/72"
                : "bg-[#f3f3f1] text-black/48"
            }`}
          >
            <Sprout className="h-3.5 w-3.5" aria-hidden="true" />
            Root
          </span>
        </div>
      ) : null}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="line-clamp-2 text-[17px] font-semibold leading-tight">
            {promptTitle}
          </h2>
          <p
            className={`mt-3 line-clamp-2 text-sm leading-6 ${
              isOpen ? "text-white/62" : "text-black/52"
            }`}
          >
            {isPending ? "Generating response..." : assistantPreview}
          </p>
        </div>
        <div
          className={`flex shrink-0 flex-col gap-2 transition ${
            isOpen || composerOpen
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
          }`}
        >
          <button
            type="button"
            disabled={isPending}
            onClick={(event) => {
              event.stopPropagation();
              setError(null);
              setComposerOpen((current) => !current);
            }}
            className={`flex h-11 w-11 items-center justify-center rounded-full transition group-hover:scale-105 disabled:cursor-not-allowed disabled:opacity-45 ${
              isOpen
                ? "bg-white text-[#070707]"
                : "bg-[#070707] text-white shadow-[0_10px_28px_rgba(7,7,7,0.18)] hover:bg-black"
            }`}
            aria-label={`Create child node from ${promptTitle}`}
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
          </button>
          {nodeData.canDelete ? (
            <button
              type="button"
              disabled={isPending}
              onClick={(event) => {
                event.stopPropagation();
                nodeData.onDeleteNode(nodeData.node);
              }}
              className={`flex h-9 w-11 items-center justify-center rounded-full opacity-0 transition group-hover:opacity-100 disabled:pointer-events-none disabled:opacity-0 ${
                isOpen
                  ? "bg-white/10 text-white/68 hover:bg-white/16 hover:text-white"
                  : "bg-ember-400/10 text-ember-500 hover:bg-ember-400/14"
              }`}
              aria-label={`Delete ${promptTitle}`}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
      {composerOpen ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submitDraft();
          }}
          onClick={(event) => event.stopPropagation()}
          className={`branchr-node-composer nodrag nowheel absolute right-0 top-[64px] z-30 w-[276px] translate-x-[calc(100%+12px)] rounded-[0.8rem] border p-2 shadow-[0_22px_70px_rgba(7,7,7,0.16)] backdrop-blur-xl ${
            isOpen
              ? "border-black/[0.06] bg-white text-[#070707]"
              : "border-black/[0.06] bg-white/96 text-[#070707]"
          }`}
        >
          <div className="flex items-start gap-2">
            <textarea
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (shouldSubmitPrompt(event)) {
                  event.preventDefault();
                  void submitDraft();
                }
                if (event.key === "Escape") {
                  event.preventDefault();
                  setComposerOpen(false);
                }
              }}
              rows={2}
              placeholder="New branch"
              className={`max-h-24 min-h-16 flex-1 resize-none rounded-[0.7rem] border bg-transparent px-3 py-2 text-sm leading-5 outline-none ${
                isOpen
                  ? "border-black/10 placeholder:text-black/35 focus:border-black/20"
                  : "border-black/10 placeholder:text-black/35 focus:border-black/20"
              }`}
            />
            <div className="flex shrink-0 flex-col gap-1.5">
              <button
                type="submit"
                disabled={submitting || !draft.trim()}
                className={`flex h-9 w-9 items-center justify-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-45 ${
                  isOpen
                    ? "bg-[#070707] text-white hover:bg-black"
                    : "bg-[#070707] text-white hover:bg-black"
                }`}
                aria-label="Create child node"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                  isOpen
                    ? "text-black/52 hover:bg-black/[0.06] hover:text-black"
                    : "text-black/52 hover:bg-black/[0.06] hover:text-black"
                }`}
                aria-label="Close branch composer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          {error ? (
            <p
              className={`mt-2 rounded-xl px-3 py-2 text-xs ${
                isOpen
                  ? "bg-ember-400/10 text-ember-500"
                  : "bg-ember-400/10 text-ember-500"
              }`}
            >
              {error}
            </p>
          ) : null}
        </form>
      ) : null}
      {HAS_MULTIPLE_MODELS || nodeData.node.child_count > 0 ? (
        <div className="mt-5 flex flex-wrap gap-2">
          {HAS_MULTIPLE_MODELS ? (
            <span
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                isOpen
                  ? "bg-white/12 text-white/72"
                  : "bg-[#f3f3f1] text-black/46"
              }`}
            >
              {modelLabel(nodeData.node.model)}
            </span>
          ) : null}
          {nodeData.node.child_count > 0 ? (
            <span
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                isOpen
                  ? "bg-white/12 text-white/72"
                  : "bg-[#f3f3f1] text-black/46"
              }`}
            >
              {nodeData.node.child_count} child
              {nodeData.node.child_count === 1 ? "" : "ren"}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function NodeHandles() {
  const handleClassName = "pointer-events-none opacity-0";

  return (
    <>
      <Handle
        id="target-left"
        type="target"
        position={Position.Left}
        className={handleClassName}
      />
      <Handle
        id="target-right"
        type="target"
        position={Position.Right}
        className={handleClassName}
      />
      <Handle
        id="target-top"
        type="target"
        position={Position.Top}
        className={handleClassName}
      />
      <Handle
        id="target-bottom"
        type="target"
        position={Position.Bottom}
        className={handleClassName}
      />
      <Handle
        id="source-left"
        type="source"
        position={Position.Left}
        className={handleClassName}
      />
      <Handle
        id="source-right"
        type="source"
        position={Position.Right}
        className={handleClassName}
      />
      <Handle
        id="source-top"
        type="source"
        position={Position.Top}
        className={handleClassName}
      />
      <Handle
        id="source-bottom"
        type="source"
        position={Position.Bottom}
        className={handleClassName}
      />
    </>
  );
}

function firstLine(value: string) {
  return value.split("\n").find(Boolean)?.trim() || "Untitled exchange";
}

function markdownPreviewText(value: string) {
  return (
    value
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/__([^_]+)__/g, "$1")
      .replace(/\*([^*\n]+)\*/g, "$1")
      .replace(/_([^_\n]+)_/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/^#{1,6}\s+/gm, "")
      .replace(/^\s*[-*+]\s+/gm, "")
      .replace(/\s+/g, " ")
      .trim() || "No response yet"
  );
}
