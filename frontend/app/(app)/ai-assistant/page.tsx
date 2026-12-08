"use client";

import * as React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircleIcon,
  BotIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  ChevronRightIcon,
  CopyIcon,
  Loader2Icon,
  PanelRightIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  SendIcon,
  UserIcon,
  XCircleIcon,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { getChatDraft, setChatDraft } from "@/lib/auth-storage";
import { toUserMessage } from "@/lib/errors";
import { queryKeys } from "@/lib/hooks/use-api";
import type { ChatStep } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";

interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "error";
  content: string;
  timestamp: string;
  steps?: ChatStep[];
  runId?: string;
  retryText?: string;
}

const SESSION_STORAGE_KEY = "eventiq_chat_session_id";
const HISTORY_STORAGE_PREFIX = "eventiq_chat_history";
const SUGGESTED_PROMPTS = [
  "Find an AI workshop this weekend",
  "Register me for the available workshop",
  "What is the cancellation policy?",
];

function createMessageId(prefix: "u" | "a" | "e"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function AiAssistantPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const historyKey = `${HISTORY_STORAGE_PREFIX}_${user?.id ?? "default"}`;
  const sessionKey = `${SESSION_STORAGE_KEY}_${user?.id ?? "default"}`;

  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [input, setInput] = React.useState("");
  const [sessionId, setSessionId] = React.useState<string | undefined>(undefined);
  const [isSending, setIsSending] = React.useState(false);
  const [selectedMsgId, setSelectedMsgId] = React.useState<string | null>(null);
  const [showStepsPane, setShowStepsPane] = React.useState(true);
  const [expandedSteps, setExpandedSteps] = React.useState<Record<string, boolean>>({});
  const bottomRef = React.useRef<HTMLDivElement | null>(null);
  const msgCounterRef = React.useRef(0);
  const hydratedRef = React.useRef(false);

  React.useEffect(() => {
    queueMicrotask(() => {
      const savedDraft = getChatDraft();
      if (savedDraft) {
        setInput(savedDraft);
        setChatDraft("");
      }
      try {
        const savedSession = window.localStorage.getItem(sessionKey);
        if (savedSession) setSessionId(savedSession);
        const savedHistory = window.localStorage.getItem(historyKey);
        if (savedHistory) {
          const parsed = JSON.parse(savedHistory) as ChatMessage[];
          if (Array.isArray(parsed)) {
            setMessages(parsed);
            msgCounterRef.current = parsed.length;
            const lastAssistant = [...parsed].reverse().find((m) => m.role === "assistant");
            if (lastAssistant) setSelectedMsgId(lastAssistant.id);
          }
        }
      } catch {
        // Ignore storage parse errors
      }
      hydratedRef.current = true;
    });
  }, [historyKey, sessionKey]);

  React.useEffect(() => {
    if (!hydratedRef.current) return;
    try {
      window.localStorage.setItem(historyKey, JSON.stringify(messages));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages, historyKey]);

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending]);

  const handleReset = () => {
    setMessages([]);
    setSessionId(undefined);
    setSelectedMsgId(null);
    try {
      window.localStorage.removeItem(sessionKey);
      window.localStorage.removeItem(historyKey);
    } catch {
      // Ignore
    }
  };

  const sendMessage = async (textToSend?: string) => {
    const trimmed = (textToSend ?? input).trim();
    if (!trimmed || isSending || trimmed.length > 1000) return;

    if (!textToSend) {
      setInput("");
    }
    setChatDraft(trimmed);

    const userMsg: ChatMessage = {
      id: createMessageId("u"),
      role: "user",
      content: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsSending(true);

    try {
      const res = await api.chat.send({ message: trimmed, session_id: sessionId });
      setChatDraft("");
      setSessionId(res.session_id);
      try {
        window.localStorage.setItem(sessionKey, res.session_id);
      } catch {
        // Ignore
      }

      const assistantMsg: ChatMessage = {
        id: createMessageId("a"),
        role: "assistant",
        content: res.reply,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        steps: res.steps,
        runId: res.run_id,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      setSelectedMsgId(assistantMsg.id);

      // Invalidate caches if mutating tools ran
      const mutating = res.steps.some((s) =>
        ["register_participant", "cancel_registration", "create_event", "update_event", "cancel_event"].includes(
          s.tool
        )
      );
      if (mutating) {
        queryClient.invalidateQueries({ queryKey: ["events"] });
        queryClient.invalidateQueries({ queryKey: queryKeys.myRegistrations });
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
      }
    } catch (err) {
      const msg = toUserMessage(err);
      const errorMsg: ChatMessage = {
        id: createMessageId("e"),
        role: "error",
        content: msg,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        retryText: trimmed,
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsSending(false);
    }
  };

  const selectedMsg =
    messages.find((m) => m.id === selectedMsgId) ??
    messages.filter((m) => m.role === "assistant").at(-1);

  return (
    <div className="flex h-[calc(100vh-7rem)] flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">AI Assistant</h1>
          <p className="text-xs text-muted-foreground">
            Ask about events, venue availability, registrations, or official policies.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleReset} data-testid="reset-chat-btn">
            <RotateCcwIcon className="mr-1.5 size-4" />
            Reset
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowStepsPane((p) => !p)}
            aria-label="Toggle agent steps panel"
          >
            <PanelRightIcon className="mr-1.5 size-4" />
            Steps
          </Button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Conversation column */}
        <Card
          className={`flex min-h-0 flex-col ${showStepsPane ? "lg:col-span-2" : "lg:col-span-3"
            }`}
        >
          <ScrollArea className="min-h-0 flex-1 p-4">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-4 py-12 text-center">
                <div className="flex size-12 items-center justify-center rounded-full border bg-muted">
                  <BotIcon className="size-6" />
                </div>
                <div className="max-w-md space-y-1">
                  <p className="font-medium">How can I help with your events today?</p>
                  <p className="text-sm text-muted-foreground">
                    Try one of these prompts to see tool calling and policy RAG in action.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  {SUGGESTED_PROMPTS.map((prompt) => (
                    <Button
                      key={prompt}
                      variant="outline"
                      size="sm"
                      className="h-auto whitespace-normal py-2 text-left text-xs"
                      onClick={() => sendMessage(prompt)}
                    >
                      {prompt}
                    </Button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {messages.map((m, idx) => (
                  <div
                    key={`${m.id}-${idx}`}
                    className={`flex gap-3 ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    {m.role !== "user" && (
                      <div className="mt-1 flex size-7 shrink-0 items-center justify-center rounded-full border bg-muted">
                        {m.role === "error" ? (
                          <AlertCircleIcon className="size-4 text-destructive" />
                        ) : (
                          <BotIcon className="size-4" />
                        )}
                      </div>
                    )}

                    <div
                      onClick={() => m.role === "assistant" && setSelectedMsgId(m.id)}
                      className={`max-w-[85%] space-y-2 rounded-lg border px-4 py-3 text-sm ${m.role === "user"
                        ? "bg-primary text-primary-foreground"
                        : m.role === "error"
                          ? "border-destructive/40 bg-destructive/10 text-destructive"
                          : `cursor-pointer bg-card ${selectedMsg?.id === m.id ? "ring-1 ring-ring" : ""
                          }`
                        }`}
                    >
                      {m.role === "user" ? (
                        <p className="whitespace-pre-wrap">{m.content}</p>
                      ) : m.role === "error" ? (
                        <div className="flex flex-wrap items-center gap-3">
                          <span>{m.content}</span>
                          {m.retryText && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => sendMessage(m.retryText)}
                            >
                              <RefreshCwIcon className="mr-1.5 size-3.5" />
                              Retry
                            </Button>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2 text-sm leading-relaxed">
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            components={{
                              table: ({ children }) => (
                                <div className="my-2 overflow-x-auto rounded-md border border-border">
                                  <table className="w-full border-collapse text-left text-xs">
                                    {children}
                                  </table>
                                </div>
                              ),
                              thead: ({ children }) => (
                                <thead className="bg-muted/60 text-muted-foreground">
                                  {children}
                                </thead>
                              ),
                              tbody: ({ children }) => (
                                <tbody className="divide-y divide-border">{children}</tbody>
                              ),
                              tr: ({ children }) => (
                                <tr className="border-b border-border last:border-b-0">{children}</tr>
                              ),
                              th: ({ children }) => (
                                <th className="px-3 py-2 font-semibold whitespace-nowrap">
                                  {children}
                                </th>
                              ),
                              td: ({ children }) => (
                                <td className="px-3 py-2 align-top">{children}</td>
                              ),
                              ul: ({ children }) => (
                                <ul className="list-disc space-y-1 pl-5">{children}</ul>
                              ),
                              ol: ({ children }) => (
                                <ol className="list-decimal space-y-1 pl-5">{children}</ol>
                              ),
                              p: ({ children }) => <p className="leading-relaxed">{children}</p>,
                              code: ({ children }) => (
                                <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                                  {children}
                                </code>
                              ),
                            }}
                          >
                            {m.content.replace(/\|\s+\|/g, "|\n|")}
                          </ReactMarkdown>
                        </div>
                      )}

                      {m.steps && m.steps.length > 0 && (
                        <div className="border-t pt-2">
                          <p className="mb-1 text-[11px] font-medium text-muted-foreground">
                            Tools used ({m.steps.length})
                          </p>
                          <div className="space-y-1">
                            {m.steps.map((step, idx) => {
                              const stepKey = `${m.id}-${idx}`;
                              const isOpen = Boolean(expandedSteps[stepKey]);
                              return (
                                <div key={stepKey} className="rounded border bg-muted/40 text-xs">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setExpandedSteps((prev) => ({
                                        ...prev,
                                        [stepKey]: !prev[stepKey],
                                      }));
                                    }}
                                    className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left"
                                  >
                                    <span className="flex items-center gap-1.5 font-mono">
                                      {step.status === "ok" ? (
                                        <CheckCircle2Icon className="size-3.5 text-emerald-600" />
                                      ) : step.status === "confirmation_required" ? (
                                        <span className="text-amber-600">Awaiting confirmation</span>
                                      ) : (
                                        <XCircleIcon className="size-3.5 text-destructive" />
                                      )}
                                      {step.tool}
                                    </span>
                                    <span className="flex items-center gap-1.5 text-muted-foreground tabular-nums">
                                      {step.latency_ms}ms
                                      {isOpen ? (
                                        <ChevronDownIcon className="size-3.5" />
                                      ) : (
                                        <ChevronRightIcon className="size-3.5" />
                                      )}
                                    </span>
                                  </button>
                                  {isOpen && (
                                    <div className="space-y-1 border-t bg-background/70 p-2 font-mono text-[11px]">
                                      <p className="text-muted-foreground">
                                        Input: {JSON.stringify(step.input)}
                                      </p>
                                      <p>Output: {step.output_summary}</p>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-1 text-[10px] opacity-70">
                        <span>{m.timestamp}</span>
                        {m.role === "assistant" && (
                          <button
                            type="button"
                            aria-label="Copy response"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigator.clipboard.writeText(m.content);
                              toast.success("Copied to clipboard");
                            }}
                            className="inline-flex items-center gap-1 hover:opacity-100"
                          >
                            <CopyIcon className="size-3" />
                            Copy
                          </button>
                        )}
                      </div>
                    </div>

                    {m.role === "user" && (
                      <div className="mt-1 flex size-7 shrink-0 items-center justify-center rounded-full border bg-muted">
                        <UserIcon className="size-4" />
                      </div>
                    )}
                  </div>
                ))}

                {isSending && (
                  <div className="flex items-center gap-3 text-sm text-muted-foreground">
                    <div className="flex size-7 items-center justify-center rounded-full border bg-muted">
                      <Loader2Icon className="size-4 animate-spin" />
                    </div>
                    <span>Assistant is thinking and running tools...</span>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>
            )}
          </ScrollArea>

          {/* Input composer */}
          <div className="border-t p-3">
            <div className="flex items-end gap-2">
              <div className="flex-1 space-y-1">
                <Textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value.slice(0, 1000))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder="Ask EventIQ to find events, register you, or check policy..."
                  rows={2}
                  disabled={isSending}
                  aria-label="Chat message"
                  className="min-h-11 max-h-36 resize-none"
                />
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>Enter to send · Shift+Enter for newline</span>
                  <span className="tabular-nums">{input.length}/1000</span>
                </div>
              </div>
              <Button
                onClick={() => sendMessage()}
                disabled={isSending || !input.trim()}
                aria-label="Send message"
              >
                {isSending ? (
                  <Loader2Icon className="size-4 animate-spin" />
                ) : (
                  <SendIcon className="size-4" />
                )}
              </Button>
            </div>
          </div>
        </Card>

        {/* Agent steps inspector */}
        {showStepsPane && (
          <Card className="hidden min-h-0 flex-col lg:flex">
            <div className="border-b px-4 py-3">
              <h2 className="text-sm font-semibold">Agent steps</h2>
              <p className="text-xs text-muted-foreground">
                Tool execution trace for the selected reply.
              </p>
            </div>
            <ScrollArea className="min-h-0 flex-1 p-4">
              {!selectedMsg || !selectedMsg.steps || selectedMsg.steps.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Select an assistant reply with tool calls to inspect inputs, outputs, and latency.
                </p>
              ) : (
                <div className="space-y-3">
                  {selectedMsg.runId && (
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {selectedMsg.runId}
                    </Badge>
                  )}
                  {selectedMsg.steps.map((s, i) => (
                    <div key={i} className="space-y-1.5 rounded-md border p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-medium">{s.tool}</span>
                        <Badge variant={s.status === "ok" ? "secondary" : "destructive"}>
                          {s.status} · {s.latency_ms}ms
                        </Badge>
                      </div>
                      <pre className="overflow-x-auto rounded bg-muted p-2 text-[11px]">
                        {JSON.stringify(s.input, null, 2)}
                      </pre>
                      <p className="text-muted-foreground">{s.output_summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </Card>
        )}
      </div>
    </div>
  );
}
