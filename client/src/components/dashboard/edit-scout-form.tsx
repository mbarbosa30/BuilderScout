import { useState } from "react";
import { Pencil, Loader2, Save, XCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Scout } from "@shared/schema";

export function EditScoutForm({ scout, onSave, isPending, onCancel }: { scout: Scout; onSave: (data: Partial<Scout>) => void; isPending: boolean; onCancel: () => void }) {
  const [author, setAuthor] = useState(scout.author);
  const [project, setProject] = useState(scout.project);
  const [ticker, setTicker] = useState(scout.ticker || "");
  const [tokenAddress, setTokenAddress] = useState(scout.tokenAddress || "");
  const [status, setStatus] = useState(scout.status);
  const [volume, setVolume] = useState(scout.volume || "");
  const [description, setDescription] = useState(scout.description);
  const [agentNote, setAgentNote] = useState(scout.agentNote || "");
  const [tweetUrl, setTweetUrl] = useState(scout.tweetUrl || "");
  const [score, setScore] = useState(String(scout.score));

  const handleSubmit = () => {
    onSave({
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
    <div className="border-t border-primary/30 py-5 space-y-4" data-testid={`form-edit-scout-${scout.id}`}>
      <div className="flex items-center gap-2 mb-2">
        <Pencil className="h-4 w-4 text-primary" />
        <span className="font-mono text-[10px] uppercase tracking-[0.15em] font-medium">Edit: {scout.project}</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs">Author / X Handle</Label>
          <Input value={author} onChange={(e) => setAuthor(e.target.value)} className="h-9 text-sm" data-testid={`input-edit-author-${scout.id}`} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Project Name</Label>
          <Input value={project} onChange={(e) => setProject(e.target.value)} className="h-9 text-sm" data-testid={`input-edit-project-${scout.id}`} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Ticker</Label>
          <Input value={ticker} onChange={(e) => setTicker(e.target.value)} placeholder="$TICKER" className="h-9 text-sm" data-testid={`input-edit-ticker-${scout.id}`} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Token Address</Label>
          <Input value={tokenAddress} onChange={(e) => setTokenAddress(e.target.value)} placeholder="0x..." className="h-9 text-sm font-mono" data-testid={`input-edit-token-address-${scout.id}`} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Status</Label>
          <Input value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 text-sm" data-testid={`input-edit-status-${scout.id}`} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Volume</Label>
          <Input value={volume} onChange={(e) => setVolume(e.target.value)} placeholder="$125k" className="h-9 text-sm" data-testid={`input-edit-volume-${scout.id}`} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Score (0-100)</Label>
          <Input type="number" value={score} onChange={(e) => setScore(e.target.value)} className="h-9 text-sm" min="0" max="100" data-testid={`input-edit-score-${scout.id}`} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Tweet URL</Label>
          <Input value={tweetUrl} onChange={(e) => setTweetUrl(e.target.value)} placeholder="https://x.com/..." className="h-9 text-sm" data-testid={`input-edit-tweet-url-${scout.id}`} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs">Description</Label>
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} className="text-sm min-h-[60px]" data-testid={`input-edit-description-${scout.id}`} />
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs">Notes</Label>
        <Textarea value={agentNote} onChange={(e) => setAgentNote(e.target.value)} className="text-sm min-h-[60px]" data-testid={`input-edit-notes-${scout.id}`} />
      </div>
      <div className="flex items-center gap-2 pt-1">
        <Button onClick={handleSubmit} disabled={isPending || !project || !description} size="sm" className="gap-2" data-testid={`button-save-edit-${scout.id}`}>
          {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Save Changes
        </Button>
        <Button onClick={onCancel} variant="ghost" size="sm" data-testid={`button-cancel-edit-${scout.id}`}>
          <XCircle className="h-3.5 w-3.5 mr-1.5" /> Cancel
        </Button>
      </div>
    </div>
  );
}
