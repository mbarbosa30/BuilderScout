import { useState } from "react";
import { 
  Activity, 
  MessageSquare, 
  Trophy, 
  Settings, 
  BarChart3, 
  History,
  Search,
  Sparkles,
  Zap,
  TrendingUp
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
    status: "Live & Trading",
    volume: "$42k",
    description: "Autonomous coding agent specifically trained on Replit templates. Integrates deeply with the agent economy."
  },
  {
    id: 2,
    type: "scout",
    author: "@agent_dev",
    project: "Nexus Protocol",
    score: 85,
    time: "15m ago",
    status: "Evaluating",
    description: "Just released the open source repo for our multi-agent communication standard on Base."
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
    description: "Finally hit 1k active users on our decentralized data marketplace! Thanks for the support everyone."
  }
];

const MOCK_MESSAGES = [
  { role: "agent", text: "ZenoScout online. I've found 3 high-potential projects in the last hour. Would you like me to review them?" },
  { role: "user", text: "Only scout projects with >500 likes and an AI/agent theme right now." },
  { role: "agent", text: "Understood. I've updated the minimum engagement threshold and added 'AI' and 'agent' to the primary keyword filters. Scanning network now..." }
];

export default function Dashboard() {
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState(MOCK_MESSAGES);
  
  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    
    setMessages([...messages, { role: "user", text: chatInput }]);
    setChatInput("");
    
    // Simulate agent response
    setTimeout(() => {
      setMessages(prev => [...prev, { 
        role: "agent", 
        text: "Criteria acknowledged. I am updating my scouting parameters immediately and will prioritize those traits in the next cycle." 
      }]);
    }, 1000);
  };

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      
      {/* Sidebar */}
      <aside className="w-64 border-r border-border/50 bg-card/30 backdrop-blur-xl flex flex-col z-10">
        <div className="p-6 flex items-center gap-3">
          <div className="relative flex h-10 w-10 shrink-0 overflow-hidden rounded-lg neon-border">
            <img src="/zeno-logo.png" alt="Zeno Vision" className="aspect-square h-full w-full object-cover" />
          </div>
          <div>
            <h1 className="font-display font-bold text-lg leading-tight text-glow">ZenoScout</h1>
            <p className="text-xs text-muted-foreground">Autonomous Growth Engine</p>
          </div>
        </div>
        
        <div className="px-4 py-2">
          <div className="bg-primary/10 border border-primary/20 rounded-lg p-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
              <span className="text-sm font-medium text-primary-foreground">System Active</span>
            </div>
            <Switch defaultChecked />
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          <Button variant="ghost" className="w-full justify-start gap-3 bg-secondary/50 text-foreground">
            <Activity className="h-4 w-4 text-primary" />
            Live Feed
          </Button>
          <Button variant="ghost" className="w-full justify-start gap-3 text-muted-foreground hover:text-foreground">
            <MessageSquare className="h-4 w-4" />
            Agent Chat
          </Button>
          <Button variant="ghost" className="w-full justify-start gap-3 text-muted-foreground hover:text-foreground">
            <Trophy className="h-4 w-4" />
            Winners Gallery
          </Button>
          <Button variant="ghost" className="w-full justify-start gap-3 text-muted-foreground hover:text-foreground">
            <BarChart3 className="h-4 w-4" />
            Analytics
          </Button>
          <Button variant="ghost" className="w-full justify-start gap-3 text-muted-foreground hover:text-foreground">
            <History className="h-4 w-4" />
            Decision Log
          </Button>
        </nav>

        <div className="p-4 border-t border-border/50">
          <Button variant="outline" className="w-full justify-start gap-3 border-border/50 hover:bg-secondary/50">
            <Settings className="h-4 w-4 text-muted-foreground" />
            Configuration
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col relative overflow-hidden">
        {/* Top Header */}
        <header className="h-16 border-b border-border/50 bg-background/50 backdrop-blur-md flex items-center justify-between px-6 z-10">
          <div className="flex items-center gap-4">
            <div className="relative w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder="Manual scout (paste URL)..." 
                className="pl-9 bg-secondary/50 border-border/50 focus-visible:ring-primary/50"
              />
            </div>
            <Button variant="default" size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-[0_0_15px_rgba(139,92,246,0.3)]">
              <Sparkles className="h-4 w-4 mr-2" />
              Scout Now
            </Button>
          </div>
          
          <div className="flex items-center gap-4 text-sm">
            <div className="flex flex-col items-end">
              <span className="text-muted-foreground">Today's Launches</span>
              <span className="font-mono font-bold text-foreground">3 / 5</span>
            </div>
            <div className="h-8 w-px bg-border/50" />
            <div className="flex flex-col items-end">
              <span className="text-muted-foreground">Network Scanned</span>
              <span className="font-mono font-bold text-primary">12m ago</span>
            </div>
          </div>
        </header>

        {/* Dashboard Area */}
        <div className="flex-1 overflow-auto p-6">
          <Tabs defaultValue="feed" className="w-full h-full flex flex-col">
            <TabsList className="bg-secondary/30 border border-border/50 p-1 w-max">
              <TabsTrigger value="feed" className="data-[state=active]:bg-primary/20 data-[state=active]:text-primary-foreground">Live Feed</TabsTrigger>
              <TabsTrigger value="chat" className="data-[state=active]:bg-primary/20 data-[state=active]:text-primary-foreground">ZenoScout Chat</TabsTrigger>
              <TabsTrigger value="config" className="data-[state=active]:bg-primary/20 data-[state=active]:text-primary-foreground">Config</TabsTrigger>
            </TabsList>

            <TabsContent value="feed" className="flex-1 mt-6 m-0 outline-none">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                
                {/* Feed Column (Spans 2) */}
                <div className="md:col-span-2 space-y-4">
                  <div className="flex items-center justify-between mb-2">
                    <h2 className="text-xl font-display font-semibold flex items-center gap-2">
                      <Zap className="h-5 w-5 text-primary" /> 
                      Recent Scouting Activity
                    </h2>
                    <Button variant="ghost" size="sm" className="text-muted-foreground">View All</Button>
                  </div>

                  {MOCK_FEED.map((item) => (
                    <Card key={item.id} className="glass-card hover:border-primary/30 transition-colors cursor-pointer group">
                      <CardContent className="p-5">
                        <div className="flex justify-between items-start mb-3">
                          <div className="flex items-center gap-3">
                            <Avatar className="h-10 w-10 border border-border/50">
                              <AvatarFallback className="bg-secondary font-mono text-xs">{item.author.substring(1, 3)}</AvatarFallback>
                            </Avatar>
                            <div>
                              <h3 className="font-semibold text-foreground group-hover:text-primary transition-colors">{item.project}</h3>
                              <p className="text-xs text-muted-foreground">{item.author} • {item.time}</p>
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-2">
                            <Badge variant={item.type === 'launch' ? 'default' : 'secondary'} className={item.type === 'launch' ? 'bg-primary/20 text-primary-foreground border-primary/30' : ''}>
                              {item.type === 'launch' ? 'Launched' : 'Evaluating'}
                            </Badge>
                            <span className="font-mono text-sm font-bold text-green-400">Score: {item.score}</span>
                          </div>
                        </div>
                        
                        <p className="text-sm text-foreground/80 mb-4 pl-13">
                          "{item.description}"
                        </p>
                        
                        {item.type === 'launch' && (
                          <div className="ml-13 p-3 bg-secondary/30 rounded-md border border-border/50 flex items-center justify-between">
                            <div className="flex items-center gap-4">
                              <div>
                                <p className="text-xs text-muted-foreground mb-1">Ticker</p>
                                <p className="font-mono font-medium text-primary">{item.ticker}</p>
                              </div>
                              <div>
                                <p className="text-xs text-muted-foreground mb-1">Status</p>
                                <p className="text-sm font-medium">{item.status}</p>
                              </div>
                              <div>
                                <p className="text-xs text-muted-foreground mb-1">24h Vol</p>
                                <p className="font-mono text-sm font-medium">{item.volume}</p>
                              </div>
                            </div>
                            <Button variant="outline" size="sm" className="border-primary/20 hover:bg-primary/10">View Token</Button>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>

                {/* Right Sidebar Column */}
                <div className="space-y-6">
                  <Card className="glass-card bg-primary/5 border-primary/20">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-lg font-display flex items-center gap-2">
                        <TrendingUp className="h-5 w-5 text-primary" />
                        Network Pulse
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="text-muted-foreground">Scout Saturation</span>
                          <span className="font-mono">84%</span>
                        </div>
                        <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
                          <div className="h-full bg-primary w-[84%] shadow-[0_0_10px_rgba(139,92,246,0.8)]" />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4 pt-2">
                        <div className="bg-secondary/40 p-3 rounded-lg border border-border/50">
                          <p className="text-xs text-muted-foreground mb-1">Profiles Scanned</p>
                          <p className="text-2xl font-mono font-light">1,204</p>
                        </div>
                        <div className="bg-secondary/40 p-3 rounded-lg border border-border/50">
                          <p className="text-xs text-muted-foreground mb-1">High Potential</p>
                          <p className="text-2xl font-mono font-light text-primary">12</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="glass-panel border-border/50">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-lg font-display text-muted-foreground">Active Focus</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="flex flex-wrap gap-2">
                        <Badge variant="outline" className="bg-primary/10 border-primary/30 text-primary-foreground">agent economy</Badge>
                        <Badge variant="outline" className="bg-primary/10 border-primary/30 text-primary-foreground">AI apps</Badge>
                        <Badge variant="outline" className="bg-secondary text-muted-foreground">base ecosystem</Badge>
                        <Badge variant="outline" className="bg-secondary text-muted-foreground">open source</Badge>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="chat" className="flex-1 mt-6 m-0 outline-none h-[calc(100vh-200px)]">
              <Card className="h-full glass-card flex flex-col overflow-hidden border-primary/10">
                <CardHeader className="border-b border-border/50 bg-secondary/20 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <Avatar className="h-12 w-12 border-2 border-primary/50 shadow-[0_0_15px_rgba(139,92,246,0.3)]">
                        <AvatarImage src="/zeno-avatar.png" />
                        <AvatarFallback>ZS</AvatarFallback>
                      </Avatar>
                      <div className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-green-500 border-2 border-background" />
                    </div>
                    <div>
                      <CardTitle className="text-xl font-display text-glow">ZenoScout Core</CardTitle>
                      <CardDescription className="text-primary/70 font-mono text-xs mt-1">xAI Grok API Connected • Learning Engine Active</CardDescription>
                    </div>
                  </div>
                </CardHeader>
                
                <CardContent className="flex-1 overflow-auto p-6 space-y-6">
                  {messages.map((msg, i) => (
                    <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[80%] rounded-2xl p-4 ${
                        msg.role === 'user' 
                          ? 'bg-primary text-primary-foreground rounded-tr-sm shadow-[0_4px_20px_rgba(139,92,246,0.2)]' 
                          : 'bg-secondary/80 border border-border/50 text-foreground rounded-tl-sm'
                      }`}>
                        <p className="text-sm leading-relaxed">{msg.text}</p>
                      </div>
                    </div>
                  ))}
                </CardContent>
                
                <div className="p-4 bg-background/50 border-t border-border/50 backdrop-blur-xl">
                  <form onSubmit={handleSendMessage} className="relative flex items-center">
                    <Input 
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Give ZenoScout high-level guidance or ask for analysis..." 
                      className="pr-12 bg-secondary/30 border-primary/20 h-12 rounded-xl focus-visible:ring-primary focus-visible:border-primary transition-all"
                    />
                    <Button type="submit" size="icon" variant="ghost" className="absolute right-1 h-10 w-10 text-primary hover:bg-primary/20 rounded-lg">
                      <Sparkles className="h-5 w-5" />
                    </Button>
                  </form>
                  <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
                    <Badge variant="outline" className="cursor-pointer hover:bg-primary/10 whitespace-nowrap text-xs text-muted-foreground" onClick={() => setChatInput("Show me the last 10 launches and why you picked them")}>
                      "Show recent reasoning"
                    </Badge>
                    <Badge variant="outline" className="cursor-pointer hover:bg-primary/10 whitespace-nowrap text-xs text-muted-foreground" onClick={() => setChatInput("Lower threshold to 65 for the next 24h")}>
                      "Lower threshold to 65"
                    </Badge>
                    <Badge variant="outline" className="cursor-pointer hover:bg-primary/10 whitespace-nowrap text-xs text-muted-foreground" onClick={() => setChatInput("Run a full network scout right now")}>
                      "Run full scout now"
                    </Badge>
                  </div>
                </div>
              </Card>
            </TabsContent>

            <TabsContent value="config" className="flex-1 mt-6 m-0 outline-none">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl">
                <Card className="glass-card">
                  <CardHeader>
                    <CardTitle className="font-display">Scouting Parameters</CardTitle>
                    <CardDescription>Adjust the core filters the agent uses to evaluate the network.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-8">
                    <div className="space-y-4">
                      <div className="flex justify-between">
                        <Label>Minimum Score Threshold</Label>
                        <span className="font-mono text-primary">85 / 100</span>
                      </div>
                      <Slider defaultValue={[85]} max={100} step={1} className="py-2" />
                      <p className="text-xs text-muted-foreground">Only posts scoring above this will be considered for an automatic launch.</p>
                    </div>

                    <div className="space-y-4">
                      <div className="flex justify-between">
                        <Label>Max Daily Launches</Label>
                        <span className="font-mono text-primary">5</span>
                      </div>
                      <Slider defaultValue={[5]} max={20} step={1} className="py-2" />
                    </div>

                    <div className="space-y-4">
                      <Label>Scout Frequency</Label>
                      <div className="flex gap-2">
                        <Button variant="outline" className="flex-1 bg-primary/10 border-primary/30 text-primary">Every 6h</Button>
                        <Button variant="outline" className="flex-1 border-border/50">Every 12h</Button>
                        <Button variant="outline" className="flex-1 border-border/50">Daily</Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <div className="space-y-8">
                  <Card className="glass-card">
                    <CardHeader>
                      <CardTitle className="font-display">Agent Behavior</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <Label>Auto-Launch via @bankrbot</Label>
                          <p className="text-xs text-muted-foreground">Reply directly to post with launch command</p>
                        </div>
                        <Switch defaultChecked />
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <Label>Auto-Collab DMs</Label>
                          <p className="text-xs text-muted-foreground">Send private DM after successful launch</p>
                        </div>
                        <Switch defaultChecked />
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <Label>Require Manual Approval</Label>
                          <p className="text-xs text-muted-foreground">Don't launch until I click approve</p>
                        </div>
                        <Switch />
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="glass-panel border-destructive/20 bg-destructive/5">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm font-medium text-destructive">Danger Zone</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <Button variant="destructive" className="w-full bg-destructive/20 text-destructive border border-destructive/50 hover:bg-destructive hover:text-white">
                        Halt All Agent Activity
                      </Button>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </TabsContent>

          </Tabs>
        </div>
      </main>
    </div>
  );
}