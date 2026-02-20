import { useState } from "react";
import { 
  Activity, 
  MessageSquare, 
  Trophy, 
  Settings, 
  History,
  Search,
  Sparkles,
  Zap,
  ArrowUpRight,
  ExternalLink,
  BrainCircuit,
  TerminalSquare,
  CheckCircle2,
  Circle,
  ThumbsUp,
  Menu,
  X
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

// Mock Data
const MOCK_FEED = [
  {
    id: 1,
    type: "launch",
    author: "@0xBuilder",
    project: "SelfClaw.ai",
    ticker: "$SCLAW",
    score: 98,
    time: "2m ago",
    status: "Live",
    volume: "$42k",
    description: "Autonomous coding agent specifically trained on Replit templates. Integrates deeply with the agent economy.",
    agentNote: "Perfect match for current parameters. High engagement, verified builder, open-source agent tool."
  },
  {
    id: 2,
    type: "scout",
    author: "@agent_dev",
    project: "Nexus Protocol",
    score: 85,
    time: "15m ago",
    status: "Evaluating",
    description: "Just released the open source repo for our multi-agent communication standard on Base.",
    agentNote: "Strong technical merit but waiting to see initial community engagement before triggering launch."
  },
  {
    id: 3,
    type: "launch",
    author: "@SarahCodes",
    project: "DataHive",
    ticker: "$DHIVE",
    score: 92,
    time: "4h ago",
    status: "Collab DM Sent",
    volume: "$125k",
    description: "Finally hit 1k active users on our decentralized data marketplace! Thanks for the support everyone.",
    agentNote: "Strong traction metrics identified. Launched and immediately followed up via DM."
  }
];

const MOCK_WINNERS = [
  { id: 1, name: "SelfClaw.ai", author: "@0xBuilder", ticker: "$SCLAW", tags: ["AI Agent", "Coding"] },
  { id: 2, name: "OmniRouter", author: "@DeFiNinja", ticker: "$OMNI", tags: ["Base", "Infrastructure"] },
  { id: 3, name: "ZenoBot", author: "@ZenoVision", ticker: "$ZBOT", tags: ["Internal", "Tooling"] },
];

const MOCK_HISTORY = [
  { id: 1, action: "Launched $SCLAW", time: "2m ago", reason: "Matched 'AI Agent' and 'Base' criteria. Score: 98." },
  { id: 2, action: "Updated parameters", time: "1h ago", reason: "User request: 'Focus only on verified creators'." },
  { id: 3, action: "Skipped @meme_dev post", time: "3h ago", reason: "Fell below 85 minimum score threshold (Score: 62)." },
];

const MOCK_MESSAGES = [
  { role: "agent", text: "ZenoScout is online. I'm actively scanning the network based on your latest parameters. How can I adjust my focus today?" },
  { role: "user", text: "Only scout projects with >500 likes and an AI/agent theme right now." },
  { role: "agent", text: "Understood. I've updated the minimum engagement threshold to 500 likes and added 'AI' and 'agent' to the primary keyword filters. Running a fresh scan now." }
];

export default function Dashboard() {
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState(MOCK_MESSAGES);
  const [activeTab, setActiveTab] = useState("feed");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  
  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    
    setMessages([...messages, { role: "user", text: chatInput }]);
    setChatInput("");
    
    // Simulate agent response
    setTimeout(() => {
      setMessages(prev => [...prev, { 
        role: "agent", 
        text: "I've processed your instructions. Parameters have been adjusted instantly." 
      }]);
    }, 800);
  };

  return (
    <div className="flex h-screen overflow-hidden bg-background text-foreground selection:bg-primary/20 selection:text-primary">
      
      {/* Mobile Menu Overlay */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-background/80 backdrop-blur-sm z-40 md:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar - Minimalist */}
      <aside className={`
        fixed inset-y-0 left-0 w-[280px] border-r border-border/40 bg-background/95 backdrop-blur-xl flex flex-col z-50 transition-transform duration-300 ease-in-out md:relative md:translate-x-0
        ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        <div className="p-6 pb-2 flex items-center justify-between">
          <div className="flex items-center gap-3 mb-8">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-sm">
              <Zap className="h-4 w-4" />
            </div>
            <div>
              <h1 className="font-semibold tracking-tight text-sm">ZenoScout</h1>
              <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                </span>
                System Active
              </p>
            </div>
          </div>
          <Button 
            variant="ghost" 
            size="icon" 
            className="md:hidden mb-8 -mr-2 text-muted-foreground hover:text-foreground"
            onClick={() => setIsMobileMenuOpen(false)}
          >
            <X className="h-5 w-5" />
          </Button>
        </div>
        
        <div className="px-4 py-2 flex-1">
          <nav className="space-y-1">
            <Button 
              variant={activeTab === "feed" ? "secondary" : "ghost"} 
              className={`w-full justify-start gap-3 h-10 ${activeTab === "feed" ? "bg-secondary text-secondary-foreground font-medium" : "text-muted-foreground"}`}
              onClick={() => {
                setActiveTab("feed");
                setIsMobileMenuOpen(false);
              }}
            >
              <Activity className="h-4 w-4" />
              Live Feed
            </Button>
            <Button 
              variant={activeTab === "chat" ? "secondary" : "ghost"} 
              className={`w-full justify-start gap-3 h-10 ${activeTab === "chat" ? "bg-secondary text-secondary-foreground font-medium" : "text-muted-foreground"}`}
              onClick={() => {
                setActiveTab("chat");
                setIsMobileMenuOpen(false);
              }}
            >
              <MessageSquare className="h-4 w-4" />
              ZenoScout Chat
            </Button>
            <Button 
              variant={activeTab === "gallery" ? "secondary" : "ghost"} 
              className={`w-full justify-start gap-3 h-10 ${activeTab === "gallery" ? "bg-secondary text-secondary-foreground font-medium" : "text-muted-foreground"}`}
              onClick={() => {
                setActiveTab("gallery");
                setIsMobileMenuOpen(false);
              }}
            >
              <Trophy className="h-4 w-4" />
              Winners Gallery
            </Button>
            <Button 
              variant={activeTab === "history" ? "secondary" : "ghost"} 
              className={`w-full justify-start gap-3 h-10 ${activeTab === "history" ? "bg-secondary text-secondary-foreground font-medium" : "text-muted-foreground"}`}
              onClick={() => {
                setActiveTab("history");
                setIsMobileMenuOpen(false);
              }}
            >
              <History className="h-4 w-4" />
              History Log
            </Button>
          </nav>
        </div>

        <div className="p-4 mt-auto">
          <Separator className="mb-4 opacity-50" />
          <Button 
            variant={activeTab === "config" ? "secondary" : "ghost"} 
            className={`w-full justify-start gap-3 h-10 ${activeTab === "config" ? "bg-secondary text-secondary-foreground font-medium" : "text-muted-foreground"}`}
            onClick={() => {
              setActiveTab("config");
              setIsMobileMenuOpen(false);
            }}
          >
            <Settings className="h-4 w-4" />
            Quick Settings
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col relative overflow-hidden bg-muted/20">
        
        {/* Top Header */}
        <header className="h-16 flex items-center justify-between px-4 md:px-8 bg-background/40 backdrop-blur-md border-b border-border/40 z-10 shrink-0">
          <div className="flex items-center gap-2 md:gap-4 w-full max-w-md">
            <Button 
              variant="ghost" 
              size="icon" 
              className="md:hidden text-muted-foreground"
              onClick={() => setIsMobileMenuOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
            
            <div className="relative w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground hidden md:block" />
              <Input 
                placeholder="Paste X URL to scout..." 
                className="md:pl-9 h-9 bg-background/50 border-border/50 focus-visible:ring-1 focus-visible:ring-primary/30 text-sm shadow-sm"
              />
            </div>
            <Button size="sm" className="h-9 whitespace-nowrap shadow-sm px-2 md:px-4">
              <Sparkles className="h-3.5 w-3.5 md:mr-2" />
              <span className="hidden md:inline">Scout Now</span>
            </Button>
          </div>
          
          <div className="hidden md:flex items-center gap-6 text-sm">
            <div className="flex flex-col items-end">
              <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Launches Today</span>
              <span className="font-mono font-medium">3 / 5</span>
            </div>
            <div className="h-8 w-px bg-border/50" />
            <div className="flex flex-col items-end">
              <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Last Scan</span>
              <span className="font-mono font-medium text-primary">12m ago</span>
            </div>
          </div>
        </header>

        {/* Dynamic Content Area */}
        <div className="flex-1 overflow-auto p-4 md:p-8">
          <div className="max-w-6xl mx-auto h-full flex flex-col">
            
            {activeTab === "feed" && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-semibold tracking-tight">Live Feed</h2>
                    <p className="text-sm text-muted-foreground mt-1">Real-time scouting decisions and launches.</p>
                  </div>
                </div>

                <div className="grid gap-4">
                  {MOCK_FEED.map((item) => (
                    <Card key={item.id} className="glass-card overflow-hidden transition-all duration-300 hover:shadow-md group border-border/40">
                      <div className="flex items-stretch">
                        {/* Status Indicator Bar */}
                        <div className={`w-1 shrink-0 ${item.type === 'launch' ? 'bg-primary' : 'bg-muted-foreground/30'}`} />
                        
                          <div className="flex-1 p-4 md:p-5 min-w-0">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start mb-4 gap-2">
                              <div className="flex items-center gap-3">
                                <Avatar className="h-10 w-10 border border-border/50 shrink-0">
                                  <AvatarFallback className="bg-secondary text-secondary-foreground font-mono text-xs">{item.author.substring(1, 3)}</AvatarFallback>
                                </Avatar>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <h3 className="font-medium text-foreground truncate max-w-[120px] sm:max-w-[200px]">{item.project}</h3>
                                    {item.type === 'launch' && (
                                      <Badge variant="outline" className="h-5 px-1.5 font-mono text-[10px] bg-primary/5 text-primary border-primary/20 shrink-0">
                                        {item.ticker}
                                      </Badge>
                                    )}
                                  </div>
                                  <p className="text-xs text-muted-foreground mt-0.5 truncate">{item.author} • {item.time}</p>
                                </div>
                              </div>
                              
                              <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-1.5 w-full sm:w-auto mt-2 sm:mt-0">
                                <Badge variant={item.type === 'launch' ? 'default' : 'secondary'} className="shadow-sm shrink-0">
                                  {item.type === 'launch' ? 'Launched' : 'Evaluating'}
                                </Badge>
                                <span className="font-mono text-xs text-muted-foreground flex items-center gap-1">
                                  Score: <span className="font-medium text-foreground">{item.score}</span>
                                </span>
                              </div>
                            </div>
                            
                            <p className="text-sm text-foreground/80 mb-4 pl-0 md:pl-13 leading-relaxed break-words">
                              "{item.description}"
                            </p>

                          <div className="ml-0 md:ml-13 p-3 bg-secondary/40 rounded-lg border border-border/40 flex items-start gap-3">
                            <BrainCircuit className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                            <div>
                              <p className="text-xs font-medium text-primary mb-1">Agent Reasoning</p>
                              <p className="text-xs text-muted-foreground leading-relaxed">{item.agentNote}</p>
                            </div>
                          </div>
                          
                          {item.type === 'launch' && (
                            <div className="ml-0 md:ml-13 mt-3 flex items-center justify-between border-t border-border/40 pt-3">
                              <div className="flex items-center gap-4 md:gap-6">
                                <div>
                                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">Status</p>
                                  <p className="text-[11px] md:text-xs font-medium flex items-center gap-1.5">
                                    <span className="relative flex h-2 w-2">
                                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                                    </span>
                                    {item.status}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">24h Vol</p>
                                  <p className="font-mono text-[11px] md:text-xs font-medium">{item.volume}</p>
                                </div>
                              </div>
                              <Button variant="ghost" size="sm" className="h-7 text-[11px] md:text-xs text-muted-foreground hover:text-foreground px-2 md:px-3">
                                View <ExternalLink className="h-3 w-3 ml-1.5 hidden md:block" />
                              </Button>
                            </div>
                          )}
                        </div>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {activeTab === "chat" && (
              <div className="h-full flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="mb-6">
                  <h2 className="text-xl font-semibold tracking-tight">Chat with ZenoScout</h2>
                  <p className="text-sm text-muted-foreground mt-1">Guide the agent using natural language.</p>
                </div>
                
                <Card className="flex-1 glass-card flex flex-col overflow-hidden border-border/40 shadow-sm">
                  <CardContent className="flex-1 overflow-auto p-6 space-y-6">
                    {messages.map((msg, i) => (
                      <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className="flex items-end gap-2 max-w-[80%]">
                          {msg.role === 'agent' && (
                            <Avatar className="h-8 w-8 border border-border/50 shrink-0">
                              <AvatarFallback className="bg-primary/10 text-primary">ZS</AvatarFallback>
                            </Avatar>
                          )}
                          <div className={`rounded-2xl px-5 py-3 ${
                            msg.role === 'user' 
                              ? 'bg-foreground text-background rounded-br-sm' 
                              : 'bg-secondary/60 border border-border/40 text-foreground rounded-bl-sm'
                          }`}>
                            <p className="text-sm leading-relaxed">{msg.text}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                  
                  <div className="p-4 bg-background/60 border-t border-border/40 backdrop-blur-xl">
                    <form onSubmit={handleSendMessage} className="relative flex items-center shadow-sm">
                      <Input 
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder="Instruct ZenoScout (e.g., 'Only scout Base AI agents with >400 likes')..." 
                        className="pr-12 bg-background border-border/50 h-12 rounded-xl focus-visible:ring-1 focus-visible:ring-primary/50 shadow-sm transition-all"
                      />
                      <Button type="submit" size="icon" className="absolute right-1.5 h-9 w-9 rounded-lg">
                        <ArrowUpRight className="h-4 w-4" />
                      </Button>
                    </form>
                    <div className="flex gap-2 mt-3 overflow-x-auto pb-1 no-scrollbar">
                      <Badge variant="secondary" className="cursor-pointer font-normal text-xs hover:bg-secondary/80 transition-colors" onClick={() => setChatInput("From now on, focus on projects like SelfClaw")}>
                        "Focus on projects like SelfClaw"
                      </Badge>
                      <Badge variant="secondary" className="cursor-pointer font-normal text-xs hover:bg-secondary/80 transition-colors" onClick={() => setChatInput("Raise quality bar for next 48 hours")}>
                        "Raise quality bar for next 48h"
                      </Badge>
                      <Badge variant="secondary" className="cursor-pointer font-normal text-xs hover:bg-secondary/80 transition-colors" onClick={() => setChatInput("Add open-source tools to my favorites")}>
                        "Favor open-source tools"
                      </Badge>
                    </div>
                  </div>
                </Card>
              </div>
            )}

            {activeTab === "gallery" && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-semibold tracking-tight">Winners Gallery</h2>
                    <p className="text-sm text-muted-foreground mt-1">Mark successful launches. ZenoScout learns from these examples.</p>
                  </div>
                  <Button variant="outline" size="sm">
                    <Sparkles className="h-3.5 w-3.5 mr-2 text-primary" />
                    Auto-Detect Winners
                  </Button>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {MOCK_WINNERS.map(winner => (
                    <Card key={winner.id} className="glass-card border-border/40 hover:border-primary/30 transition-all duration-300">
                      <CardHeader className="pb-3">
                        <div className="flex justify-between items-start">
                          <CardTitle className="text-base font-medium">{winner.name}</CardTitle>
                          <Badge variant="outline" className="bg-primary/5 text-primary border-primary/20 font-mono text-[10px]">
                            {winner.ticker}
                          </Badge>
                        </div>
                        <CardDescription>{winner.author}</CardDescription>
                      </CardHeader>
                      <CardContent className="pb-4">
                        <div className="flex flex-wrap gap-1.5">
                          {winner.tags.map(tag => (
                            <Badge key={tag} variant="secondary" className="text-[10px] font-normal px-1.5">
                              {tag}
                            </Badge>
                          ))}
                        </div>
                      </CardContent>
                      <CardFooter className="pt-0 flex gap-2">
                         <Button variant="default" size="sm" className="w-full text-xs h-8">
                           <ThumbsUp className="h-3 w-3 mr-1.5" /> Reference Set
                         </Button>
                      </CardFooter>
                    </Card>
                  ))}
                  <Card className="glass-card border-dashed border-2 border-border/60 flex flex-col items-center justify-center text-center p-6 text-muted-foreground hover:bg-secondary/20 hover:text-foreground transition-colors cursor-pointer">
                    <div className="h-10 w-10 rounded-full bg-secondary flex items-center justify-center mb-3">
                      <TerminalSquare className="h-5 w-5" />
                    </div>
                    <p className="text-sm font-medium">Add Example Manually</p>
                    <p className="text-xs mt-1">Paste URL to train agent</p>
                  </Card>
                </div>
              </div>
            )}

            {activeTab === "history" && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div>
                  <h2 className="text-xl font-semibold tracking-tight">History Log</h2>
                  <p className="text-sm text-muted-foreground mt-1">Searchable record of every agent decision and parameter change.</p>
                </div>
                
                <Card className="glass-card border-border/40">
                  <div className="p-4 border-b border-border/40">
                    <div className="relative max-w-sm">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input placeholder="Search decisions..." className="pl-9 h-9 bg-background/50 text-sm" />
                    </div>
                  </div>
                  <div className="p-0">
                    <div className="divide-y divide-border/40">
                      {MOCK_HISTORY.map(log => (
                        <div key={log.id} className="p-4 flex gap-4 hover:bg-secondary/20 transition-colors">
                          <div className="mt-1 shrink-0 text-muted-foreground">
                            {log.action.includes("Launched") ? <Zap className="h-4 w-4 text-primary" /> : 
                             log.action.includes("Updated") ? <Settings className="h-4 w-4" /> : 
                             <Circle className="h-4 w-4" />}
                          </div>
                          <div className="flex-1">
                            <div className="flex justify-between items-center mb-1">
                              <p className="text-sm font-medium text-foreground">{log.action}</p>
                              <span className="text-xs text-muted-foreground">{log.time}</span>
                            </div>
                            <p className="text-sm text-muted-foreground leading-relaxed">{log.reason}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </Card>
              </div>
            )}

            {activeTab === "config" && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div>
                  <h2 className="text-xl font-semibold tracking-tight">Quick Settings</h2>
                  <p className="text-sm text-muted-foreground mt-1">Changes take effect on the next cycle immediately.</p>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl">
                  <Card className="glass-card border-border/40 shadow-sm">
                    <CardHeader className="pb-4 border-b border-border/40">
                      <CardTitle className="text-base font-medium">Scouting Engine</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6 pt-6">
                      <div className="space-y-4">
                        <div className="flex justify-between">
                          <Label className="text-sm">Minimum Score Threshold</Label>
                          <span className="font-mono text-sm font-medium">85</span>
                        </div>
                        <Slider defaultValue={[85]} max={100} step={1} className="py-2" />
                      </div>

                      <div className="space-y-4">
                        <div className="flex justify-between">
                          <Label className="text-sm">Max Daily Launches</Label>
                          <span className="font-mono text-sm font-medium">5</span>
                        </div>
                        <Slider defaultValue={[5]} max={20} step={1} className="py-2" />
                      </div>

                      <div className="space-y-3">
                        <Label className="text-sm">Scout Frequency</Label>
                        <div className="flex gap-2">
                          <Button variant="default" className="flex-1 h-9 bg-foreground text-background">Every 6h</Button>
                          <Button variant="outline" className="flex-1 h-9 bg-background/50">Every 12h</Button>
                          <Button variant="outline" className="flex-1 h-9 bg-background/50">Daily</Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <div className="space-y-6">
                    <Card className="glass-card border-border/40 shadow-sm">
                      <CardHeader className="pb-4 border-b border-border/40">
                        <CardTitle className="text-base font-medium">Public Behavior</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-5 pt-6">
                        <div className="flex items-center justify-between">
                          <div className="space-y-0.5 mr-4">
                            <Label className="text-sm">Auto-Launch Reply</Label>
                            <p className="text-xs text-muted-foreground">Reply directly using @bankrbot</p>
                          </div>
                          <Switch defaultChecked />
                        </div>
                        <Separator className="opacity-50" />
                        <div className="flex items-center justify-between">
                          <div className="space-y-0.5 mr-4">
                            <Label className="text-sm">Auto-Collab DMs</Label>
                            <p className="text-xs text-muted-foreground">Warm private DM after launch</p>
                          </div>
                          <Switch defaultChecked />
                        </div>
                        <Separator className="opacity-50" />
                        <div className="flex items-center justify-between">
                          <div className="space-y-0.5 mr-4">
                            <Label className="text-sm">Require Manual Approval</Label>
                            <p className="text-xs text-muted-foreground">Review before launching</p>
                          </div>
                          <Switch />
                        </div>
                      </CardContent>
                    </Card>

                    <Button variant="outline" className="w-full text-xs text-muted-foreground hover:text-foreground h-9">
                      Export Full Configuration Configuration
                    </Button>
                  </div>
                </div>
              </div>
            )}

          </div>
        </div>
      </main>
    </div>
  );
}