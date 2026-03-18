import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { ArrowUpRight, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { Message } from "@shared/schema";
import { formatTimestamp } from "@/lib/dashboard-utils";
import { BankrAgentPanel } from "@/components/dashboard/bankr-panel";

export function ChatPanel() {
  const [chatInput, setChatInput] = useState("");
  const [chatMode, setChatMode] = useState<"scout" | "bankr">("scout");
  const chatEndRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();

  const { data: messagesData = [], isLoading: loadingMessages } = useQuery<Message[]>({
    queryKey: ["/api/messages"],
  });

  const sendMessage = useMutation({
    mutationFn: async (text: string) => {
      const res = await apiRequest("POST", "/api/messages", { role: "user", text });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/messages"] });
      queryClient.invalidateQueries({ queryKey: ["/api/history"] });
    },
  });

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || sendMessage.isPending) return;
    sendMessage.mutate(chatInput);
    setChatInput("");
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messagesData, sendMessage.isPending]);

  return (
    <div className="h-full flex flex-col">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium">Chat</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {chatMode === "scout" ? "Talk to BuilderScout — ask about builders, evaluate projects, or adjust strategy." : "Talk to Bankr — manage wallets, deploy tokens, and execute transactions."}
          </p>
        </div>
        <div className="flex items-center gap-0 border border-foreground/10">
          <button
            onClick={() => setChatMode("scout")}
            aria-pressed={chatMode === "scout"}
            className={`px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors ${
              chatMode === "scout" ? 'bg-foreground text-background font-medium' : 'text-muted-foreground hover:text-foreground'
            }`}
            data-testid="chat-mode-scout"
          >
            Scout AI
          </button>
          <button
            onClick={() => setChatMode("bankr")}
            aria-pressed={chatMode === "bankr"}
            className={`px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors border-l border-foreground/10 ${
              chatMode === "bankr" ? 'bg-foreground text-background font-medium' : 'text-muted-foreground hover:text-foreground'
            }`}
            data-testid="chat-mode-bankr"
          >
            Bankr Agent
          </button>
        </div>
      </div>

      {chatMode === "scout" ? (
        <div className="border border-foreground/10 flex flex-col overflow-hidden h-[calc(100vh-200px)]">
          <div className="flex-1 overflow-auto p-6 space-y-4">
            {loadingMessages ? (
              <div className="space-y-4 animate-pulse">
                <div className="flex justify-start"><div className="h-10 w-48 bg-foreground/[0.04]" /></div>
                <div className="flex justify-end"><div className="h-10 w-36 bg-foreground/[0.06]" /></div>
                <div className="flex justify-start"><div className="h-16 w-64 bg-foreground/[0.04]" /></div>
              </div>
            ) : messagesData.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-muted-foreground space-y-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.15em]">No Messages</p>
                <p className="text-sm">Start a conversation with BuilderScout</p>
              </div>
            ) : (
              messagesData.map((msg) => (
                <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`} data-testid={`msg-${msg.id}`}>
                  <div className="max-w-[80%]">
                    <span className="font-mono text-[9px] uppercase tracking-[0.15em] text-muted-foreground mb-1 block">
                      {msg.role === 'agent' ? 'BuilderScout' : 'You'}
                    </span>
                    <div className={`px-4 py-2.5 ${
                      msg.role === 'user' 
                        ? 'bg-foreground text-background' 
                        : 'border-l-2 border-foreground/10'
                    }`}>
                      <p className="text-sm leading-relaxed">{msg.text}</p>
                    </div>
                    <span className="font-mono text-[9px] text-muted-foreground/40 mt-1 block">
                      {msg.createdAt ? formatTimestamp(msg.createdAt) : ''}
                    </span>
                  </div>
                </div>
              ))
            )}
            {sendMessage.isPending && (
              <div className="flex justify-start">
                <div>
                  <span className="font-mono text-[9px] uppercase tracking-[0.15em] text-muted-foreground mb-1 block">BuilderScout</span>
                  <div className="px-4 py-2.5 border-l-2 border-foreground/10">
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  </div>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>
          
          <div className="p-4 border-t border-foreground/10">
            <form onSubmit={handleSendMessage} className="relative flex items-center">
              <Input 
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Instruct BuilderScout..." 
                className="pr-12 h-10 font-mono text-sm border-foreground/10"
                data-testid="input-chat"
                disabled={sendMessage.isPending}
              />
              <Button type="submit" size="icon" className="absolute right-1 h-8 w-8" disabled={sendMessage.isPending} data-testid="button-send-chat" aria-label="Send message">
                <ArrowUpRight className="h-4 w-4" />
              </Button>
            </form>
            <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
              {["Show top builders ready for launch", "What's the graduation rate?", "Find builders with high traction", "Evaluate this project for launch", "Run a full scan now"].map(suggestion => (
                <button
                  key={suggestion} 
                  className="font-mono text-[10px] text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap underline" 
                  onClick={() => setChatInput(suggestion)}
                  data-testid={`chip-${suggestion.substring(0, 10)}`}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <BankrAgentPanel />
      )}
    </div>
  );
}
