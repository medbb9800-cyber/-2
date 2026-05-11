/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef } from 'react';
import { 
  Send, 
  Bot, 
  User, 
  Plus, 
  MessageSquare, 
  Trash2, 
  Settings,
  Sparkles,
  Code,
  PenTool,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Cpu,
  Menu,
  X,
  ThumbsUp,
  ThumbsDown,
  RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import { AssistantService, Message as ServiceMessage } from './services/assistant';
import { ChatThread, Message } from './types';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const QUICK_ACTIONS = [
  { id: 'code', label: 'ساعدني في البرمجة', icon: Code, color: 'text-blue-400', bg: 'bg-blue-400/10' },
  { id: 'write', label: 'اكتب لي مقالاً', icon: PenTool, color: 'text-purple-400', bg: 'bg-purple-400/10' },
  { id: 'learn', label: 'اشرح لي مفهوماً', icon: BookOpen, color: 'text-green-400', bg: 'bg-green-400/10' },
  { id: 'plan', label: 'خطط ليومي', icon: Calendar, color: 'text-orange-400', bg: 'bg-orange-400/10' },
];

export default function App() {
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [userContext, setUserContext] = useState<string>('');
  const [isExpertMode, setIsExpertMode] = useState(true);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isLearning, setIsLearning] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [mounted, setMounted] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const assistantRef = useRef<AssistantService | null>(null);

  const activeThread = threads.find(t => t.id === activeThreadId);

  useEffect(() => {
    setMounted(true);
    // Load threads from localStorage
    const saved = localStorage.getItem('assistant_threads');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setThreads(parsed);
        if (parsed.length > 0) setActiveThreadId(parsed[0].id);
      } catch (e) {
        console.error("Failed to parse saved threads", e);
      }
    }

    // Load settings from localStorage
    const savedExpert = localStorage.getItem('assistant_expert');
    if (savedExpert !== null) setIsExpertMode(JSON.parse(savedExpert));

    // Load context from localStorage
    const savedContext = localStorage.getItem('assistant_context');
    if (savedContext) setUserContext(savedContext);

    // Initialize Assistant
    const apiKey = (process.env as any).GEMINI_API_KEY || (process.env as any).API_KEY;
    if (apiKey && !assistantRef.current) {
      assistantRef.current = new AssistantService(apiKey);
    }
  }, []);

  useEffect(() => {
    if (threads.length > 0) {
      localStorage.setItem('assistant_threads', JSON.stringify(threads));
    }
    localStorage.setItem('assistant_context', userContext);
    localStorage.setItem('assistant_expert', JSON.stringify(isExpertMode));
  }, [threads, userContext, isExpertMode]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages, isTyping]);

  const createNewThread = () => {
    const newThread: ChatThread = {
      id: Math.random().toString(36).substring(7),
      title: 'محادثة جديدة',
      messages: [],
      updatedAt: Date.now()
    };
    setThreads([newThread, ...threads]);
    setActiveThreadId(newThread.id);
  };

  const deleteThread = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const newThreads = threads.filter(t => t.id !== id);
    setThreads(newThreads);
    if (activeThreadId === id) {
      setActiveThreadId(newThreads.length > 0 ? newThreads[0].id : null);
    }
  };

  const handleSend = async (text: string = input) => {
    if (!text.trim() || isTyping) return;
    
    let currentThreadId = activeThreadId;
    if (!currentThreadId) {
      const newThread: ChatThread = {
        id: Math.random().toString(36).substring(7),
        title: text.substring(0, 30) + (text.length > 30 ? '...' : ''),
        messages: [],
        updatedAt: Date.now()
      };
      setThreads([newThread, ...threads]);
      setActiveThreadId(newThread.id);
      currentThreadId = newThread.id;
    }

    const userMessage: Message = {
      id: Math.random().toString(36).substring(7),
      role: 'user',
      content: text,
      timestamp: Date.now()
    };

    setThreads(prev => prev.map(t => 
      t.id === currentThreadId ? { ...t, messages: [...t.messages, userMessage], updatedAt: Date.now() } : t
    ));
    setInput('');
    setIsTyping(true);

    try {
      const apiKey = (process.env as any).GEMINI_API_KEY || (process.env as any).API_KEY;
      if (!apiKey) throw new Error("API Key is missing");

      if (!assistantRef.current) {
        assistantRef.current = new AssistantService(apiKey);
      }

      const history: ServiceMessage[] = (threads.find(t => t.id === currentThreadId)?.messages || []).map(m => ({
        role: m.role,
        content: m.content
      }));

      const modelMessage: Message = {
        id: Math.random().toString(36).substring(7),
        role: 'model',
        content: '',
        timestamp: Date.now()
      };

      setThreads(prev => prev.map(t => 
        t.id === currentThreadId ? { ...t, messages: [...t.messages, modelMessage] } : t
      ));

      let fullContent = "";
      for await (const chunk of assistantRef.current.sendMessageStream(text, history, userContext, isExpertMode)) {
        if (chunk) {
          fullContent += chunk;
          setThreads(prev => prev.map(t => 
            t.id === currentThreadId ? {
              ...t,
              messages: t.messages.map(m => m.id === modelMessage.id ? { ...m, content: fullContent } : m)
            } : t
          ));
        }
      }

      // Feature: Auto-evolve after response
      setTimeout(() => evolveAssistant(text, fullContent), 1000);

      // Update thread title if it's the first message
      const thread = threads.find(t => t.id === currentThreadId);
      if (thread && thread.messages.length <= 1) {
        setThreads(prev => prev.map(t => 
          t.id === currentThreadId ? { ...t, title: text.substring(0, 30) + (text.length > 30 ? '...' : '') } : t
        ));
      }

    } catch (error) {
      console.error("Chat Error:", error);
      const errorMessage: Message = {
        id: Math.random().toString(36).substring(7),
        role: "model",
        content: "عذراً، حدث خطأ أثناء الاتصال بالذكاء الاصطناعي. يرجى التحقق من مفتاح API أو المحاولة مرة أخرى لاحقاً.",
        timestamp: Date.now()
      };
      setThreads(prev => prev.map(t => 
        t.id === currentThreadId ? { ...t, messages: [...t.messages, errorMessage] } : t
      ));
    } finally {
      setIsTyping(false);
    }
  };

  const evolveAssistant = async (userPrompt: string, aiResponse: string) => {
    if (!assistantRef.current || isLearning) return;
    
    setIsLearning(true);
    try {
      const evolutionPrompt = `
أنت الآن في مرحلة "تجهيز الذاكرة قصيرة المدى وتطوير الذات". 
حلل التفاعل الأخير بينك وبين المستخدم لاستخلاص دروس لبناء شخصيتك وتطوير معرفتك:

1. الأخطاء: هل صحح لك المستخدم معلومة؟ هل طلب منك تغيير أسلوبك؟ (سجل هذا لتتجنبه مستقبلاً).
2. المجالات والاهتمامات: ما هي المواضيع التي تهم المستخدم حالياً؟ (برمجة، طب، تجارة.. الخ).
3. الشخصية والآراء: ما هي نبرة الصوت التي يفضلها؟ هل أبدى رأياً في الأفكار التي طرحتها؟

المعرفة المخزنة حالياً:
"${userContext}"

التفاعل الأخير:
المستخدم: "${userPrompt}"
أنت: "${aiResponse}"

المطلوب:
رد بنسخة محدثة، منظمة، وموجزة جداً (نقاط) تشمل الجديد فقط. حافظ على المعلومات القديمة المهمة. لا تضف أي نص خارج للنطاق.
`;
      const updatedContext = await assistantRef.current.sendMessage(evolutionPrompt, []);
      if (updatedContext && updatedContext.trim() !== userContext.trim()) {
        setUserContext(updatedContext.trim());
      }
    } catch (e) {
      console.error("Evolution failed", e);
    } finally {
      setIsLearning(false);
    }
  };

  if (!mounted) return null;

  return (
    <div className="flex h-screen bg-[#080808] text-gray-100 overflow-hidden font-sans" dir="rtl">
      {/* Background Orbs */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-10%] right-[-10%] w-[400px] h-[400px] bg-blue-600/10 blur-[120px] rounded-full animate-pulse" />
        <div className="absolute bottom-[-10%] left-[-10%] w-[400px] h-[400px] bg-purple-600/10 blur-[120px] rounded-full delay-700 animate-pulse" />
      </div>

      {/* Sidebar */}
      <motion.aside 
        initial={false}
        animate={{ width: isSidebarOpen ? 280 : 0, opacity: isSidebarOpen ? 1 : 0 }}
        className={cn(
          "relative z-20 flex flex-col border-l border-white/10 glass-dark transition-all duration-300",
          !isSidebarOpen && "pointer-events-none border-none"
        )}
      >
        <div className="p-4 flex flex-col h-full">
          <button 
            onClick={createNewThread}
            className="w-full h-12 flex items-center justify-center gap-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-2xl transition-all group active:scale-95"
          >
            <Plus className="w-5 h-5 group-hover:rotate-90 transition-transform duration-300" />
            <span className="font-semibold">محادثة جديدة</span>
          </button>

          <div className="mt-8 flex-1 overflow-y-auto space-y-2 scrollbar-hide">
            <div className="px-2 mb-6">
              <h3 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-3 flex items-center justify-between">
                <span>ذاكرة المساعد</span>
                {isLearning && <Sparkles className="w-3 h-3 text-yellow-400 animate-spin" />}
              </h3>
              <div className="p-3 bg-blue-500/5 rounded-2xl border border-blue-500/10 text-[10px] text-gray-400 leading-relaxed italic max-h-24 overflow-y-auto scrollbar-hide">
                {userContext || "لا أزال أتعرف عليك لتطوير نفسي..."}
              </div>
            </div>

            <h3 className="px-2 text-xs font-bold text-gray-500 uppercase tracking-widest mb-4">المحادثات الأخيرة</h3>
            {threads.length === 0 && (
              <div className="text-center p-8 text-gray-600 text-sm">لا توجد محادثات سابقة</div>
            )}
            {threads.map((thread) => (
              <div
                key={thread.id}
                onClick={() => setActiveThreadId(thread.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    setActiveThreadId(thread.id);
                  }
                }}
                role="button"
                tabIndex={0}
                className={cn(
                  "w-full p-4 flex items-center gap-3 rounded-2xl transition-all group relative overflow-hidden cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50",
                  activeThreadId === thread.id 
                    ? "bg-white/10 border border-white/10" 
                    : "hover:bg-white/5 border border-transparent"
                )}
              >
                <MessageSquare className={cn("w-4 h-4", activeThreadId === thread.id ? "text-blue-400" : "text-gray-500")} />
                <span className="text-sm font-medium truncate flex-1 text-right">{thread.title}</span>
                <button 
                  onClick={(e) => deleteThread(thread.id, e)}
                  className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 transition-opacity relative z-10"
                  aria-label="حذف المحادثة"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-white/10 space-y-2">
            <button 
              onClick={() => {
                if (confirm("هل أنت متأكد من حذف جميع المحادثات؟")) {
                  setThreads([]);
                  setActiveThreadId(null);
                  localStorage.removeItem('assistant_threads');
                }
              }}
              className="w-full p-3 flex items-center gap-3 hover:bg-red-500/10 rounded-xl text-gray-500 hover:text-red-400 transition-all"
            >
              <Trash2 className="w-5 h-5" />
              <span className="text-sm">حذف جميع المحادثات</span>
            </button>
            <button className="w-full p-3 flex items-center gap-3 hover:bg-white/5 rounded-xl text-gray-400 hover:text-white transition-all">
              <Settings className="w-5 h-5" />
              <span className="text-sm">الإعدادات</span>
            </button>
          </div>
        </div>
      </motion.aside>

      {/* Main Chat Area */}
      <main className="relative flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="relative z-10 h-16 border-b border-white/10 flex items-center justify-between px-6 bg-black/40 backdrop-blur-md">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 hover:bg-white/5 rounded-lg text-gray-400 transition-all"
            >
              {isSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="flex items-center gap-2">
              <div className="p-1 px-2.5 bg-blue-600/20 rounded-lg border border-blue-500/20">
                <Cpu className="w-5 h-5 text-blue-500" />
              </div>
              <h1 className="font-bold tracking-tight text-white">مساعد | Musa'id</h1>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="hidden md:flex items-center gap-3 px-3 py-1.5 bg-white/5 rounded-full border border-white/5">
              <span className={cn("text-[10px] font-bold uppercase tracking-wider", isExpertMode ? "text-blue-400" : "text-gray-500")}>
                {isExpertMode ? "الوضع المتقدم" : "الوضع العادي"}
              </span>
              <button
                onClick={() => setIsExpertMode(!isExpertMode)}
                className={cn(
                  "relative w-10 h-5 rounded-full transition-colors duration-300",
                  isExpertMode ? "bg-blue-600" : "bg-gray-700"
                )}
              >
                <div className={cn(
                  "absolute top-1 w-3 h-3 bg-white rounded-full transition-all duration-300",
                  isExpertMode ? "left-1" : "left-6"
                )} />
              </button>
            </div>
            
            <div className="flex items-center gap-2 text-xs text-gray-500 bg-white/5 px-3 py-1.5 rounded-full border border-white/5">
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
              Gemini 3 Flash
            </div>
          </div>
        </header>

        {/* Message View */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-6 md:p-12 space-y-8">
          <AnimatePresence>
            {!activeThread || activeThread.messages.length === 0 ? (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="h-full flex flex-col items-center justify-center text-center max-w-2xl mx-auto space-y-12"
              >
                <div className="space-y-4">
                  <div className="w-20 h-20 bg-gradient-to-br from-blue-500 to-purple-600 rounded-3xl flex items-center justify-center mx-auto shadow-2xl shadow-blue-500/20 float">
                    <Bot className="w-10 h-10 text-white" />
                  </div>
                  <h2 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-500">
                    كيف يمكنني مساعدتك اليوم؟
                  </h2>
                  <p className="text-gray-500 max-w-sm mx-auto">
                    أنا مساعدك الشخصي الذكي، جاهز للإجابة على أسئلتك، مساعدتك في البرمجة، التخطيط، أو أي شيء آخر.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
                  {QUICK_ACTIONS.map((action) => (
                    <button
                      key={action.id}
                      onClick={() => handleSend(action.label)}
                      className="p-5 flex items-center gap-4 bg-white/5 border border-white/10 rounded-2xl hover:bg-white/10 hover:scale-[1.02] active:scale-[0.98] transition-all text-right group"
                    >
                      <div className={cn("p-3 rounded-xl transition-colors", action.bg)}>
                        <action.icon className={cn("w-5 h-5", action.color)} />
                      </div>
                      <span className="font-semibold text-gray-200">{action.label}</span>
                    </button>
                  ))}
                </div>
              </motion.div>
            ) : (
              activeThread.messages.map((msg, i) => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, x: msg.role === 'user' ? 20 : -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className={cn(
                    "flex gap-4 max-w-4xl mx-auto",
                    msg.role === 'user' ? "flex-row-reverse" : "flex-row"
                  )}
                >
                  <div className={cn(
                    "flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center border",
                    msg.role === 'user' 
                      ? "bg-white/10 border-white/10" 
                      : "bg-blue-600/10 border-blue-500/20"
                  )}>
                    {msg.role === 'user' ? <User className="w-5 h-5 text-gray-400" /> : <Bot className="w-5 h-5 text-blue-500" />}
                  </div>
                  <div className={cn(
                    "flex-1 px-5 py-4 rounded-3xl group/msg",
                    msg.role === 'user' 
                      ? "bg-white/5 text-gray-200 rounded-tr-none" 
                      : "bg-blue-600/5 text-gray-100 rounded-tl-none border border-blue-500/10"
                  )}>
                    <div className="markdown-body">
                      <ReactMarkdown>{msg.content}</ReactMarkdown>
                    </div>
                    {msg.role === 'model' && (
                      <div className="mt-4 flex items-center gap-3 opacity-0 group-hover/msg:opacity-100 transition-opacity border-t border-white/5 pt-2">
                        <button 
                          onClick={() => evolveAssistant("هذا الرد أعجبني جداً، استمر بهذا الأسلوب", msg.content)}
                          className="p-1 px-2 hover:bg-blue-500/20 rounded text-[10px] text-gray-500 hover:text-blue-400 flex items-center gap-1 transition-colors"
                          title="أعجبني"
                        >
                          <ThumbsUp className="w-3 h-3" />
                          <span>أعجبني</span>
                        </button>
                        <button 
                          onClick={() => {
                            const correction = prompt("ما هو الخطأ في هذا الرد؟ أو كيف يمكن تحسينه؟");
                            if (correction) {
                              evolveAssistant(`هذا الرد به خطأ أو نقص: ${correction}`, msg.content);
                            }
                          }}
                          className="p-1 px-2 hover:bg-red-500/20 rounded text-[10px] text-gray-500 hover:text-red-400 flex items-center gap-1 transition-colors"
                          title="هناك خطأ"
                        >
                          <ThumbsDown className="w-3 h-3" />
                          <span>هناك خطأ</span>
                        </button>
                      </div>
                    )}
                  </div>
                </motion.div>
              ))
            )}
            {isTyping && (
              <motion.div 
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                className="flex gap-4 max-w-4xl mx-auto"
              >
                <div className="flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center border bg-blue-600/10 border-blue-500/20">
                  <Bot className="w-5 h-5 text-blue-500" />
                </div>
                <div className="flex-1 px-5 py-4 bg-blue-600/5 rounded-3xl rounded-tl-none border border-blue-500/10 flex items-center gap-2">
                  <div className="flex gap-1">
                    <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce [animation-delay:-0.3s]" />
                    <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce [animation-delay:-0.15s]" />
                    <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce" />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar */}
        <div className="relative z-10 p-6 bg-gradient-to-t from-[#080808] to-transparent">
          <div className="max-w-4xl mx-auto relative group">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="اسألني عن أي شيء..."
              className="w-full min-h-[64px] max-h-[200px] bg-white/5 border border-white/10 rounded-3xl p-4 pr-6 pl-16 focus:outline-none focus:ring-2 focus:ring-blue-500/30 transition-all resize-none glass-dark scrollbar-hide text-right leading-relaxed text-gray-100 placeholder:text-gray-600"
              rows={1}
            />
            <div className="absolute top-1/2 left-3 -translate-y-1/2 flex items-center gap-2">
              <button 
                onClick={() => handleSend()}
                disabled={!input.trim() || isTyping}
                className="p-3 bg-blue-600 hover:bg-blue-500 text-white rounded-2xl transition-all shadow-xl shadow-blue-600/20 disabled:hidden active:scale-90"
              >
                {isTyping ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5 rotate-180" />}
              </button>
            </div>
            
            {/* Disclaimer */}
            <div className="mt-3 text-center text-[10px] text-gray-600 uppercase tracking-widest">
              قد يرتكب الذكاء الاصطناعي أخطاء. تحقق من المعلومات الهامة.
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
