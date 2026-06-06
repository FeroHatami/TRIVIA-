import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Trophy, Sparkles, Cpu, Award, Play, ArrowRight, RotateCcw, 
  CheckCircle2, XCircle, AlertCircle, HelpCircle, BookOpen, Coffee, Flame
} from "lucide-react";
import { PERSONALITIES, HostPersonality, ClientSessionState, TriviaQuestion } from "./types";

// Custom typing/ticker effect for host speech to make it feel like a living dialouge
function TypewriterText({ text, speed = 15, onComplete }: { text: string; speed?: number; onComplete?: () => void }) {
  const [displayedText, setDisplayedText] = useState("");

  useEffect(() => {
    setDisplayedText("");
    if (!text) return;

    let index = 0;
    const interval = setInterval(() => {
      setDisplayedText((prev) => prev + text[index]);
      index++;
      if (index >= text.length) {
        clearInterval(interval);
        if (onComplete) onComplete();
      }
    }, speed);

    return () => clearInterval(interval);
  }, [text, speed]);

  return <p className="leading-relaxed whitespace-pre-line">{displayedText}</p>;
}

export default function App() {
  const [personalities, setPersonalities] = useState<HostPersonality[]>(PERSONALITIES);
  const [selectedPersonality, setSelectedPersonality] = useState<HostPersonality>(PERSONALITIES[0]);
  const [category, setCategory] = useState("Pop Culture");
  const [customCategory, setCustomCategory] = useState("");
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>("medium");
  
  const [gameState, setGameState] = useState<ClientSessionState | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState("");
  const [errorString, setErrorString] = useState<string | null>(null);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Suggested high-quality pre-set categories
  const PRESET_CATEGORIES = [
    { name: "General Knowledge", icon: "🧠" },
    { name: "Pop Culture", icon: "🍿" },
    { name: "Science & Tech", icon: "⚡" },
    { name: "World History", icon: "📜" },
    { name: "Movies & TV", icon: "🎬" },
    { name: "Gaming", icon: "🎮" },
  ];

  // Map personality loading phrases to keep user laughing/engaged
  const getLoadingPhrase = (id: string) => {
    switch (id) {
      case "sarcastic-bot":
        return [
          "Calibrating snark subroutines...",
          "Compiling queries that you will likely miss...",
          "Analyzing human neural limits (found none)...",
          "Connecting to database of supreme truths..."
        ];
      case "coach-sparky":
        return [
          "Inhaling protein shake... *gulp*!",
          "Scribbling winning trivia plays!",
          "BLOWING THE WHISTLE! HUSTLE UP!",
          "Overlocking scoreboard registers!"
        ];
      case "professor-crank":
        return [
          "Brewing overly bitter, stale coffee...",
          "Dragging myself to the exam draft board...",
          "Sighing deeply at your record...",
          "Reluctantly writing trivia questions..."
        ];
      case "lady-gwendolyn":
        return [
          "Steeping the finest Camomile tea leaves...",
          "Polishing gold-rimmed porcelain saucers...",
          "Drafting polite inquiries with pristine feathers...",
          "Tuning the manor garden harp..."
        ];
      case "captain-redbeard":
        return [
          "Unrolling dusty sea maps...",
          "Plundering the vault of ancient knowledge...",
          "Polishing rusty cutlasses...",
          "Gathering questions from the locker room of Davey Jones..."
        ];
      default:
        return ["Consulting the oracle...", "Building your trivia match..."];
    }
  };

  // Set up rotation of loading messages
  useEffect(() => {
    if (!loading) return;
    const phrases = getLoadingPhrase(selectedPersonality.id);
    setLoadingStep(phrases[0]);
    
    let index = 1;
    const interval = setInterval(() => {
      setLoadingStep(phrases[index % phrases.length]);
      index++;
    }, 1800);

    return () => clearInterval(interval);
  }, [loading, selectedPersonality]);

  // Load backend host configurations on launch
  useEffect(() => {
    fetch("/api/personalities")
      .then((res) => {
        if (res.ok) return res.json();
        throw new Error("Unable to contact backend personalities config.");
      })
      .then((data) => setPersonalities(data))
      .catch((err) => console.log("Standard client personalities used. Root error:", err));
  }, []);

  // Set selected host whenever choice changes
  const handleHostChange = (p: HostPersonality) => {
    setSelectedPersonality(p);
  };

  // Initialize and spin up trivia round using backend
  const handleCreateGame = async () => {
    setLoading(true);
    setErrorString(null);
    setSelectedOption(null);

    const finalCategory = customCategory.trim() !== "" ? customCategory.trim() : category;

    try {
      const response = await fetch("/api/game/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personalityId: selectedPersonality.id,
          category: finalCategory,
          difficulty,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Server failed to provision quiz.");
      }

      setGameState(data);
    } catch (err: any) {
      console.error(err);
      setErrorString(err.message || "An unexpected network error occurred.");
    } finally {
      setLoading(false);
    }
  };

  // State conversion from Intro to actual playing questions
  const handleStartPlaying = async () => {
    if (!gameState) return;
    setLoading(true);
    try {
      const res = await fetch("/api/game/start-playing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: gameState.id }),
      });
      const data = await res.json();
      setGameState(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Submit actual selected option
  const handleSubmitAnswer = async () => {
    if (!gameState || selectedOption === null || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/game/submit-answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: gameState.id,
          selectedIndex: selectedOption,
        }),
      });
      const data = await res.json();
      setGameState(data);
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  // Shift/advance question index
  const handleNextQuestion = async () => {
    if (!gameState) return;
    setLoading(true);
    setSelectedOption(null);
    try {
      const res = await fetch("/api/game/next", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: gameState.id }),
      });
      const data = await res.json();
      setGameState(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Re-enter setup lobby
  const handleRestart = () => {
    setGameState(null);
    setSelectedOption(null);
  };

  // Retrieve active host bg style
  const getBgClass = (id: string) => {
    switch (id) {
      case "sarcastic-bot": return "cyber-grid bg-slate-950 text-slate-100";
      case "coach-sparky": return "sports-court bg-orange-950/20 bg-slate-950 text-slate-100";
      case "professor-crank": return "academic-dust bg-stone-950 text-stone-100";
      case "lady-gwendolyn": return "damask-pattern bg-rose-950/20 bg-slate-950 text-slate-100";
      case "captain-redbeard": return "ocean-draft bg-zinc-950 text-slate-100";
      default: return "bg-slate-900 text-slate-100";
    }
  };

  return (
    <div id="trivia-app-container" className={`min-h-screen font-sans transition-colors duration-500 flex flex-col ${getBgClass(gameState?.personalityId || selectedPersonality.id)}`}>
      {/* Dynamic Header */}
      <header id="main-header" className="border-b border-white/10 backdrop-blur-md sticky top-0 z-50 py-3 px-6 shrink-0 bg-slate-950/60">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/10">
              <Trophy className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="font-display font-bold text-lg tracking-wide bg-gradient-to-r from-white via-slate-200 to-indigo-300 bg-clip-text text-transparent">
                AI TRIVIA HOST
              </h1>
              <p className="text-[10px] font-mono text-slate-400">POWERED BY GEMINI 3.5</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {gameState && gameState.status !== "setup" && (
              <div className="flex items-center gap-3 font-mono text-xs">
                <div className="px-3 py-1 bg-white/5 rounded-lg border border-white/10">
                  <span className="text-slate-400 mr-1">Points:</span>
                  <span className="font-bold text-yellow-400">{gameState.score}</span>
                </div>
                <div className="px-3 py-1 bg-white/5 rounded-lg border border-white/10">
                  <span className="text-slate-400 mr-1">Progress:</span>
                  <span className="font-bold text-indigo-400">{gameState.currentQuestionIndex + 1}/{gameState.totalQuestions}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-grow flex items-center justify-center p-4 md:p-8">
        <div className="w-full max-w-4xl min-h-[500px]">
          <AnimatePresence mode="wait">
            {/* 1. LOBBY SETUP SCREEN */}
            {!gameState && !loading && (
              <motion.div
                key="lobby-setup"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.3 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-6"
              >
                {/* Host Select Pillar */}
                <div className="lg:col-span-7 space-y-5">
                  <div className="bg-slate-900/40 p-5 rounded-2xl border border-white/10 backdrop-blur-md">
                    <h2 className="font-display font-semibold text-lg text-slate-100 flex items-center gap-2 mb-4">
                      <Sparkles className="h-4 w-4 text-indigo-400" /> Choose Your Host Personality
                    </h2>

                    <div className="space-y-3">
                      {personalities.map((p) => {
                        const isSelected = selectedPersonality.id === p.id;
                        return (
                          <button
                            key={p.id}
                            id={`host-choice-${p.id}`}
                            onClick={() => handleHostChange(p)}
                            className={`w-full text-left p-4 rounded-xl flex items-start gap-4 transition-all border-2 relative overflow-hidden ${
                              isSelected
                                ? `bg-slate-900/60 border-indigo-500 shadow-xl shadow-indigo-950/20`
                                : "bg-slate-900/10 hover:bg-white/5 border-white/5"
                            }`}
                          >
                            <span className="text-3xl float-avatar inline-block shrink-0 mt-1">{p.avatar}</span>
                            <div className="space-y-1 pr-4">
                              <h3 className="font-display font-medium text-sm text-slate-100 flex items-center gap-1.5">
                                {p.name}
                                {isSelected && (
                                  <span className="text-[9px] uppercase font-mono bg-indigo-500/20 text-indigo-300 font-bold px-1.5 py-0.5 rounded border border-indigo-500/30">
                                    Host Designated
                                  </span>
                                )}
                              </h3>
                              <p className="text-[11px] font-mono text-slate-400 font-medium">{p.title}</p>
                              <p className="text-xs text-slate-300 line-clamp-2">{p.description}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Match Options Pillar */}
                <div className="lg:col-span-5 space-y-5">
                  <div className="bg-slate-900/40 p-5 rounded-2xl border border-white/10 backdrop-blur-md h-full flex flex-col justify-between">
                    <div className="space-y-5">
                      <h2 className="font-display font-semibold text-lg text-slate-100 flex items-center gap-2">
                        <Cpu className="h-4 w-4 text-purple-400" /> Trivia Parameters
                      </h2>

                      {/* Select Category */}
                      <div className="space-y-2">
                        <label className="text-xs font-mono text-slate-400 block">Round Topic Category</label>
                        <div className="grid grid-cols-2 gap-2">
                          {PRESET_CATEGORIES.map((cat) => {
                            const isSelected = category === cat.name && customCategory === "";
                            return (
                              <button
                                key={cat.name}
                                onClick={() => {
                                  setCategory(cat.name);
                                  setCustomCategory("");
                                }}
                                className={`py-2 px-3 text-xs rounded-xl flex items-center gap-2 border transition-all ${
                                  isSelected
                                    ? "bg-indigo-600 border-indigo-500 text-white font-medium"
                                    : "bg-white/5 border-white/10 text-slate-300 hover:bg-white/10"
                                }`}
                              >
                                <span className="text-sm">{cat.icon}</span>
                                <span className="truncate">{cat.name}</span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="mt-3">
                          <span className="text-[10px] font-mono text-slate-400 block mb-1">Or create ANY custom topic dynamically:</span>
                          <input
                            type="text"
                            placeholder="e.g. Harry Potter Spells, JavaScript Promises"
                            value={customCategory}
                            onChange={(e) => setCustomCategory(e.target.value)}
                            className="w-full text-xs font-sans px-3 py-2 bg-slate-900/50 hover:bg-slate-950/50 focus:bg-slate-950 rounded-xl border border-white/10 focus:border-indigo-500 text-slate-100 outline-none transition-all placeholder:text-slate-500"
                          />
                        </div>
                      </div>

                      {/* Select Difficulty */}
                      <div className="space-y-2">
                        <label className="text-xs font-mono text-slate-400 block">Target Challenge Level</label>
                        <div className="flex gap-2">
                          {(['easy', 'medium', 'hard'] as const).map((diff) => {
                            const isSelected = difficulty === diff;
                            return (
                              <button
                                key={diff}
                                onClick={() => setDifficulty(diff)}
                                className={`flex-1 py-1.5 text-xs text-center capitalize rounded-xl border transition-all ${
                                  isSelected
                                    ? diff === "easy"
                                      ? "bg-green-600/20 border-green-500/80 text-green-300 font-medium font-mono"
                                      : diff === "medium"
                                      ? "bg-amber-600/20 border-amber-500/80 text-amber-300 font-medium font-mono"
                                      : "bg-red-600/20 border-red-500/80 text-red-300 font-medium font-mono"
                                    : "bg-white/5 border-white/10 text-slate-300 hover:bg-white/10 font-mono"
                                }`}
                              >
                                {diff}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Launch Match Event Button */}
                    <div className="pt-6">
                      {errorString && (
                        <div className="mb-4 bg-red-950/40 p-3 rounded-xl border border-red-500/20 text-xs text-red-400 flex items-start gap-2">
                          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
                          <div className="space-y-1">
                            <p className="font-semibold">Match Construction Interrupted</p>
                            <p>{errorString}</p>
                          </div>
                        </div>
                      )}

                      <button
                        onClick={handleCreateGame}
                        className="w-full py-4 text-sm font-display font-semibold font-bold tracking-wide rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 text-white hover:from-indigo-600 hover:to-purple-700 shadow-xl shadow-indigo-950/40 transform active:scale-98 transition-all flex items-center justify-center gap-2"
                      >
                        <Play className="h-4 w-4 fill-white" /> Launch Trivia Match with {selectedPersonality.avatar}
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* 2. LOADING SCREEN WITH CHARACTER REASSURANCES */}
            {loading && (
              <motion.div
                key="loading-screen"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="flex flex-col items-center justify-center text-center p-12 min-h-[450px]"
              >
                <div className="relative mb-6">
                  {/* Glowing pulses */}
                  <div className={`absolute inset-0 rounded-full blur-xl opacity-30 animate-pulse bg-gradient-to-r ${selectedPersonality.accentColor}`}></div>
                  <div className="text-7xl relative float-avatar">{selectedPersonality.avatar}</div>
                </div>

                <div className="space-y-3 max-w-md">
                  <h3 className="font-display font-medium text-lg text-slate-100">
                    Drafting trivia match...
                  </h3>
                  
                  {/* Dynamic personality loading dialogue */}
                  <div className="p-3.5 bg-white/5 border border-white/10 rounded-xl font-mono text-xs text-indigo-300 inline-block">
                    {loadingStep}
                  </div>

                  <p className="text-xs text-slate-400">
                    Gemini is handcrafting an array of 5 trivia questions matching your custom settings. Hold tight!
                  </p>
                </div>
              </motion.div>
            )}

            {/* 3. INTRO SCREEN */}
            {gameState && gameState.status === "intro" && !loading && (
              <motion.div
                key="intro-screen"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.3 }}
                className="max-w-xl mx-auto space-y-6"
              >
                <div className="bg-slate-900/40 p-6 md:p-8 rounded-2xl border border-white/10 backdrop-blur-md text-center space-y-6">
                  <div className="text-6xl float-avatar mb-2">{selectedPersonality.avatar}</div>
                  
                  <div className="space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-widest bg-indigo-500/20 px-2 py-0.5 rounded text-indigo-300 font-bold border border-indigo-500/30">
                      Match Host Active
                    </span>
                    <h2 className="font-display font-bold text-2xl text-slate-100">{selectedPersonality.name}</h2>
                    <p className="text-xs text-slate-400 font-mono">{selectedPersonality.title}</p>
                  </div>

                  {/* Typing Dialogue Bubble */}
                  <div className="relative bg-slate-950/60 p-5 rounded-xl border border-white/10 text-slate-200 text-sm italic">
                    {/* Speech pointer */}
                    <div className="absolute -top-2 left-1/2 transform -translate-x-1/2 w-4 h-4 bg-slate-950 border-t border-l border-white/10 rotate-45"></div>
                    <TypewriterText text={gameState.hostIntroText || ""} />
                  </div>

                  {/* Setup parameters details tag */}
                  <div className="grid grid-cols-3 gap-3 text-center border-t border-b border-white/5 py-3 font-mono text-xs text-slate-400">
                    <div>
                      <span className="block text-[10px] text-slate-500">CATEGORY</span>
                      <span className="font-semibold text-slate-200">{gameState.category}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">DIFFICULTY</span>
                      <span className={`font-semibold capitalize ${
                        gameState.difficulty === 'easy' ? 'text-green-400' : gameState.difficulty === 'medium' ? 'text-yellow-400' : 'text-red-400'
                      }`}>{gameState.difficulty}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">STRETCH</span>
                      <span className="font-semibold text-slate-200">5 Questions</span>
                    </div>
                  </div>

                  <button
                    onClick={handleStartPlaying}
                    className={`w-full py-4 text-sm font-display font-semibold font-bold rounded-xl bg-gradient-to-r ${selectedPersonality.accentColor} text-white shadow-lg active:scale-98 transform transition-all flex items-center justify-center gap-2`}
                  >
                    Enter Trivia Arena <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* 4. ACTIVE QUESTION INTERFACE */}
            {gameState && gameState.status === "playing" && !loading && gameState.currentQuestion && (
              <motion.div
                key="playing-match"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.3 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-6"
              >
                {/* Host Column Reaction Dialogue Preview */}
                <div className="lg:col-span-4 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-white/10 pb-6 lg:pb-0 lg:pr-6">
                  <div className="space-y-4 text-center lg:text-left">
                    <div className="text-6xl float-avatar mx-auto lg:mx-0 w-20 h-20 bg-slate-900 rounded-full flex items-center justify-center border border-white/10">
                      {selectedPersonality.avatar}
                    </div>
                    <div>
                      <h3 className="font-display font-semibold text-slate-100 text-sm">{selectedPersonality.name}</h3>
                      <p className="text-[11px] font-mono text-slate-400">{selectedPersonality.title}</p>
                    </div>
                  </div>

                  {/* Character banner indicator */}
                  <div className={`mt-6 p-4 rounded-xl border ${selectedPersonality.bannerBg} text-xs leading-relaxed space-y-2`}>
                    <p className="font-bold flex items-center gap-1.5 uppercase tracking-wide font-mono text-[9px]">
                      <Flame className="h-3 w-3 animate-pulse" /> Host Challenge
                    </p>
                    <p>
                      "Focus carefully. Every correct answer scores and fuels your total evaluation standard. Miss one and face my distinct wrath!"
                    </p>
                  </div>
                </div>

                {/* Main Quiz Options Column */}
                <div className="lg:col-span-8 space-y-5 flex flex-col justify-between">
                  {/* Card Question content */}
                  <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10 backdrop-blur-md space-y-6">
                    <div className="flex justify-between items-center text-xs font-mono text-slate-400">
                      <span className="bg-indigo-500/10 px-2 py-0.5 border border-indigo-500/20 rounded text-indigo-300">
                        Question {gameState.currentQuestionIndex + 1} of {gameState.totalQuestions}
                      </span>
                      <span className="text-yellow-400 flex items-center gap-1 font-bold">
                        <Award className="h-4 w-4 shrink-0 text-yellow-400" /> +{gameState.currentQuestion.points} pts
                      </span>
                    </div>

                    <h2 className="font-display font-medium text-lg md:text-xl text-slate-100 leading-snug">
                      {gameState.currentQuestion.question}
                    </h2>

                    {/* Multiple choice options */}
                    <div className="grid grid-cols-1 gap-3">
                      {gameState.currentQuestion.options.map((option, index) => {
                        const optionMarker = String.fromCharCode(65 + index); // A, B, C, D
                        const isSelected = selectedOption === index;
                        return (
                          <button
                            key={index}
                            onClick={() => setSelectedOption(index)}
                            className={`w-full text-left p-4 rounded-xl flex items-center gap-4 transition-all border ${
                              isSelected
                                ? "bg-indigo-600/20 border-indigo-500 text-indigo-100"
                                : "bg-slate-950/40 hover:bg-white/5 border-white/10 text-slate-200"
                            }`}
                          >
                            <span className={`w-7 h-7 shrink-0 rounded-lg flex items-center justify-center font-mono text-xs border ${
                              isSelected
                                ? "bg-indigo-500 border-indigo-400 text-white"
                                : "bg-white/5 border-white/10 text-slate-400"
                            }`}>
                              {optionMarker}
                            </span>
                            <span className="text-sm font-medium">{option}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Submission triggers */}
                  <div className="flex justify-end pt-2">
                    <button
                      disabled={selectedOption === null || submitting}
                      onClick={handleSubmitAnswer}
                      className={`px-8 py-3.5 text-xs font-mono font-bold tracking-wider rounded-xl transition-all uppercase flex items-center gap-2 ${
                        selectedOption === null
                          ? "bg-slate-800 text-slate-500 border border-slate-700/50 cursor-not-allowed"
                          : `bg-slate-100 hover:bg-white text-slate-950 shadow-lg cursor-pointer transform active:scale-95`
                      }`}
                    >
                      {submitting ? "Transmitting..." : "Submit Answer"} <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </motion.div>
            )}

            {/* 5. QUESTION FEEDBACK & COMMENTARY */}
            {gameState && gameState.status === "question_feedback" && !loading && gameState.lastFeedback && (
              <motion.div
                key="question-feedback"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.3 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-6"
              >
                {/* Left Host Column containing Dynamic Host reaction */}
                <div className="lg:col-span-5 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-white/10 pb-6 lg:pb-0 lg:pr-6">
                  <div className="space-y-4">
                    <div className="flex items-center gap-4">
                      <div className="text-6xl float-avatar bg-slate-900 w-16 h-16 rounded-full flex items-center justify-center border border-white/10 shrink-0">
                        {selectedPersonality.avatar}
                      </div>
                      <div>
                        <h3 className="font-display font-semibold text-slate-100 text-sm">{selectedPersonality.name}</h3>
                        <p className="text-[11px] font-mono text-slate-400">{selectedPersonality.title}</p>
                      </div>
                    </div>

                    {/* Custom host reaction speech dialogue bubble */}
                    <div className="relative bg-slate-950/60 p-5 rounded-xl border border-white/10 text-slate-200 text-xs italic mt-4">
                      {/* Speech pointer */}
                      <div className="absolute top-1/2 -left-2 transform -translate-y-1/2 w-4.5 h-4.5 bg-slate-950 border-b border-l border-white/10 rotate-45 hidden lg:block"></div>
                      <TypewriterText text={gameState.lastFeedback.reaction || ""} />
                    </div>
                  </div>

                  {/* Question Points Summary Score */}
                  <div className="mt-6 bg-white/5 p-4 rounded-xl border border-white/10 flex items-center justify-between">
                    <span className="text-xs font-mono text-slate-400">Answer Status:</span>
                    <span className={`text-xs font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded ${
                      gameState.lastFeedback.isCorrect ? "bg-green-500/20 text-green-300 border border-green-500/30" : "bg-red-500/20 text-red-300 border border-red-500/30"
                    }`}>
                      {gameState.lastFeedback.isCorrect ? "Correct" : "Incorrect"}
                    </span>
                  </div>
                </div>

                {/* Right Question Solution Options Reveal column */}
                <div className="lg:col-span-7 space-y-5">
                  <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10 backdrop-blur-md space-y-6">
                    <h3 className="font-mono text-xs text-slate-400 flex items-center gap-1.5 border-b border-white/5 pb-2.5">
                      <HelpCircle className="h-3.5 w-3.5" /> Trivia Resolution
                    </h3>

                    {/* Highlighted Choices list */}
                    <div className="space-y-3">
                      {gameState.currentQuestion?.options.map((option, index) => {
                        const optionMarker = String.fromCharCode(65 + index);
                        const isSelected = gameState.lastFeedback?.selectedIndex === index;
                        const isCorrectOption = gameState.lastFeedback?.correctAnswerIndex === index;

                        let styleClasses = "bg-slate-950/40 border-white/15 text-slate-400";
                        let ringColor = "border-white/10 text-slate-500";
                        let statusIcon = null;

                        if (isCorrectOption) {
                          styleClasses = "bg-green-650/15 border-green-500/70 text-green-200";
                          ringColor = "bg-green-500 border-green-400 text-white";
                          statusIcon = <CheckCircle2 className="h-4 w-4 text-green-400 shrink-0 ml-auto" />;
                        } else if (isSelected && !isCorrectOption) {
                          styleClasses = "bg-red-650/15 border-red-500/70 text-red-200";
                          ringColor = "bg-red-500 border-red-400 text-white";
                          statusIcon = <XCircle className="h-4 w-4 text-red-400 shrink-0 ml-auto" />;
                        }

                        return (
                          <div
                            key={index}
                            className={`p-4 rounded-xl flex items-center gap-4 border transition-all ${styleClasses}`}
                          >
                            <span className={`w-7 h-7 shrink-0 rounded-lg flex items-center justify-center font-mono text-xs border ${ringColor}`}>
                              {optionMarker}
                            </span>
                            <span className="text-sm font-medium">{option}</span>
                            {statusIcon}
                          </div>
                        );
                      })}
                    </div>

                    {/* Solution Explanation Box */}
                    <div className="bg-white/5 p-4 rounded-xl border border-white/10 space-y-1.5 text-xs text-slate-300">
                      <p className="font-mono font-bold text-[10px] text-slate-400 uppercase tracking-widest flex items-center gap-1">
                        <BookOpen className="h-3.5 w-3.5 text-indigo-400" /> Explanation Details
                      </p>
                      <p className="leading-relaxed">
                        {gameState.lastFeedback.explanation}
                      </p>
                    </div>
                  </div>

                  {/* Advance Action */}
                  <div className="flex justify-end pt-2">
                    <button
                      onClick={handleNextQuestion}
                      className={`px-8 py-3.5 text-xs font-mono font-bold tracking-wider rounded-xl transition-all uppercase flex items-center gap-2 bg-gradient-to-r ${selectedPersonality.accentColor} text-white shadow-lg cursor-pointer transform active:scale-95`}
                    >
                      Continue Match <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </motion.div>
            )}

            {/* 6. OUTRO ENDGAME SUMMARY */}
            {gameState && gameState.status === "finished" && !loading && (
              <motion.div
                key="outro-screen"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.3 }}
                className="max-w-2xl mx-auto space-y-6"
              >
                {/* Scorecard block */}
                <div className="bg-slate-900/40 p-6 md:p-8 rounded-2xl border border-white/10 backdrop-blur-md text-center space-y-6">
                  {/* Achievement medal */}
                  <div className="h-20 w-20 mx-auto bg-gradient-to-br from-yellow-400 via-amber-500 to-orange-600 rounded-2xl flex items-center justify-center shadow-2xl shadow-yellow-500/10 float-avatar">
                    <Trophy className="h-10 w-10 text-white" />
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-widest bg-yellow-500/20 px-2.5 py-0.5 rounded text-yellow-300 font-bold border border-yellow-500/30">
                      Match Finished
                    </span>
                    <h2 className="font-display font-bold text-2xl text-slate-100">Performance Summary</h2>
                    <p className="text-xs text-slate-400">Host evaluated trivia outcome results</p>
                  </div>

                  {/* Dual stats boxes */}
                  <div className="grid grid-cols-2 gap-4 max-w-sm mx-auto">
                    <div className="bg-slate-950/60 p-4 rounded-xl border border-white/10 text-center">
                      <span className="text-[10px] text-slate-500 font-mono uppercase block">Total Points</span>
                      <span className="text-2xl font-display font-bold text-yellow-400">{gameState.score}</span>
                    </div>
                    <div className="bg-slate-950/60 p-4 rounded-xl border border-white/10 text-center">
                      <span className="text-[10px] text-slate-500 font-mono uppercase block">Accuracy Rate</span>
                      <span className="text-2xl font-display font-bold text-indigo-400">
                        {Math.round((gameState.score / (5 * (gameState.difficulty === 'easy' ? 100 : gameState.difficulty === 'medium' ? 200 : 300))) * 100)}%
                      </span>
                    </div>
                  </div>

                  {/* Typing Dialogue Bubble from Host */}
                  <div className="relative bg-slate-950/60 p-5 rounded-xl border border-white/10 text-slate-200 text-sm italic text-left">
                    <div className="flex items-center gap-3 border-b border-white/5 pb-2 mb-3">
                      <span className="text-3xl">{selectedPersonality.avatar}</span>
                      <div>
                        <p className="text-xs font-bold text-slate-100 font-display leading-none">{selectedPersonality.name}</p>
                        <p className="text-[9px] font-mono text-slate-500 italic mt-0.5">Final parting remarks</p>
                      </div>
                    </div>
                    <TypewriterText text={gameState.hostOutroText || ""} />
                  </div>

                  <button
                    onClick={handleRestart}
                    className="w-full py-4 text-sm font-display font-bold rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white shadow-lg active:scale-98 transform transition-all flex items-center justify-center gap-2"
                  >
                    <RotateCcw className="h-4 w-4" /> Start a New Trivia Match
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Footer credits info line */}
      <footer className="border-t border-white/5 py-4 px-6 shrink-0 bg-slate-950/20 text-center">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center justify-between gap-2 text-xs text-slate-500 font-mono">
          <p>© 2026 AI Trivia Host Inc. Powered by Gemini & Node.</p>
          <p className="flex items-center gap-1">
            <Coffee className="h-3.5 w-3.5 text-amber-500" /> Fully scalable AI dialogue sessions
          </p>
        </div>
      </footer>
    </div>
  );
}
