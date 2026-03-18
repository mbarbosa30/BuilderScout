import { useState } from "react";
import { Plus, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function AddProjectForm({ onAdd, isPending, onCancel }: { onAdd: (data: Record<string, unknown>) => void; isPending: boolean; onCancel: () => void }) {
  const [author, setAuthor] = useState("");
  const [project, setProject] = useState("");
  const [ticker, setTicker] = useState("");
  const [tokenAddress, setTokenAddress] = useState("");
  const [status, setStatus] = useState("Live");
  const [volume, setVolume] = useState("");
  const [description, setDescription] = useState("");
  const [agentNote, setAgentNote] = useState("");
  const [tweetUrl, setTweetUrl] = useState("");
  const [score, setScore] = useState("0");

  const handleSubmit = () => {
    if (!author || !project || !description) return;
    onAdd({
      type: "launch",
      author: author.startsWith("@") ? author : `@${author}`,
      project,
      ticker: ticker || null,
      tokenAddress: tokenAddress || null,
      score: parseInt(score) || 0,
      status,
      volume: volume || null,
      description,
      agentNote: agentNote || null,
      tweetUrl: tweetUrl || null,
    });
  };

  return (
    <div className="border-t border-primary/20 py-5 space-y-4" data-testid="form-add-project">
      <div className="flex items-center gap-2 mb-2">
        <Plus className="h-4 w-4 text-primary" />
        <span className="font-mono text-[10px] uppercase tracking-[0.15em] font-medium">Add Launched Project</span>
        <span className="text-xs text-muted-foreground ml-2">Add a project that already has a token launched.</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs">Author / X Handle *</Label>
          <Input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="@builder" className="h-9 text-sm" data-testid="input-add-author" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Project Name *</Label>
          <Input value={project} onChange={(e) => setProject(e.target.value)} placeholder="Project Name" className="h-9 text-sm" data-testid="input-add-project" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Ticker</Label>
          <Input value={ticker} onChange={(e) => setTicker(e.target.value)} placeholder="$TICKER" className="h-9 text-sm" data-testid="input-add-ticker" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Token Address</Label>
          <Input value={tokenAddress} onChange={(e) => setTokenAddress(e.target.value)} placeholder="0x..." className="h-9 text-sm font-mono" data-testid="input-add-token-address" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Status</Label>
          <Input value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Live" className="h-9 text-sm" data-testid="input-add-status" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Volume</Label>
          <Input value={volume} onChange={(e) => setVolume(e.target.value)} placeholder="$125k" className="h-9 text-sm" data-testid="input-add-volume" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Score (0-100)</Label>
          <Input type="number" value={score} onChange={(e) => setScore(e.target.value)} placeholder="0" className="h-9 text-sm" min="0" max="100" data-testid="input-add-score" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Tweet URL</Label>
          <Input value={tweetUrl} onChange={(e) => setTweetUrl(e.target.value)} placeholder="https://x.com/..." className="h-9 text-sm" data-testid="input-add-tweet-url" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs">Description *</Label>
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What does this project do?" className="text-sm min-h-[60px]" data-testid="input-add-description" />
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs">Notes</Label>
        <Textarea value={agentNote} onChange={(e) => setAgentNote(e.target.value)} placeholder="Any additional notes..." className="text-sm min-h-[60px]" data-testid="input-add-notes" />
      </div>
      <div className="flex items-center gap-2 pt-1">
        <Button onClick={handleSubmit} disabled={isPending || !author || !project || !description} size="sm" className="gap-2" data-testid="button-submit-project">
          {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
          Add to Feed
        </Button>
        <Button onClick={onCancel} variant="ghost" size="sm" data-testid="button-cancel-add-project">Cancel</Button>
      </div>
    </div>
  );
}
