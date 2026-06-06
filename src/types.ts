export interface HostPersonality {
  id: string;
  name: string;
  title: string;
  description: string;
  avatar: string; // Emoji
  accentColor: string; // Tailwind class
  borderColor: string; // Tailwind class
  buttonColor: string; // Tailwind class
  bannerBg: string; // Tailwind class text/bg
}

export interface TriviaQuestion {
  id: string;
  question: string;
  options: string[];
  points: number;
}

export interface ServerQuestion extends TriviaQuestion {
  correctAnswerIndex: number;
  explanation: string;
}

export interface GameSession {
  id: string;
  personalityId: string;
  category: string;
  difficulty: 'easy' | 'medium' | 'hard';
  questions: ServerQuestion[];
  currentQuestionIndex: number;
  score: number;
  status: 'setup' | 'intro' | 'playing' | 'question_feedback' | 'finished';
  hostIntroText: string;
  hostOutroText: string;
  userAnswers: {
    questionId: string;
    selectedIndex: number;
    isCorrect: boolean;
    reaction: string;
    scoreGained: number;
  }[];
}

export interface ClientSessionState {
  id: string;
  personalityId: string;
  category: string;
  difficulty: 'easy' | 'medium' | 'hard';
  currentQuestionIndex: number;
  totalQuestions: number;
  score: number;
  status: 'setup' | 'intro' | 'playing' | 'question_feedback' | 'finished';
  hostIntroText?: string;
  hostOutroText?: string;
  currentQuestion?: TriviaQuestion;
  lastFeedback?: {
    isCorrect: boolean;
    correctAnswerIndex: number;
    explanation: string;
    reaction: string;
    selectedIndex: number;
  };
}

export const PERSONALITIES: HostPersonality[] = [
  {
    id: "sarcastic-bot",
    name: "T-3000 Sarcastic Bot",
    title: "Consequential Snark Engine",
    description: "Finds human logic amusingly basic. Speaks in dry, binary-infused sarcasm.",
    avatar: "🤖",
    accentColor: "from-cyan-500 to-blue-600",
    borderColor: "border-cyan-500/30",
    buttonColor: "bg-cyan-600 hover:bg-cyan-700 text-white shadow-cyan-900/10",
    bannerBg: "bg-slate-900 border-cyan-500/20 text-cyan-400"
  },
  {
    id: "coach-sparky",
    name: "Coach Sparky",
    title: "High-Octane Motivator",
    description: "Screams in caps, blows invisible whistles, and believes trivia is a contact sport.",
    avatar: "📣",
    accentColor: "from-orange-500 to-red-600",
    borderColor: "border-orange-500/30",
    buttonColor: "bg-orange-600 hover:bg-orange-700 text-white shadow-orange-950/10",
    bannerBg: "bg-amber-950/20 border-orange-500/20 text-orange-400"
  },
  {
    id: "professor-crank",
    name: "Professor Crank",
    title: "Grumpy Tenured Academic",
    description: "Sleep-deprived, holds a coffee mug, and wonders why he agreed to host this.",
    avatar: "☕",
    accentColor: "from-stone-600 to-neutral-800",
    borderColor: "border-stone-500/30",
    buttonColor: "bg-stone-700 hover:bg-stone-800 text-white",
    bannerBg: "bg-stone-900 border-stone-500/20 text-stone-300"
  },
  {
    id: "lady-gwendolyn",
    name: "Lady Gwendolyn",
    title: "Victorian High-Society Dame",
    description: "Extremely delicate, drinks high tea, and writes beautifully flowery paragraphs.",
    avatar: "🫖",
    accentColor: "from-rose-400 to-pink-600",
    borderColor: "border-rose-400/35",
    buttonColor: "bg-rose-500 hover:bg-rose-600 text-white shadow-rose-950/10",
    bannerBg: "bg-rose-950/10 border-rose-500/20 text-rose-400"
  },
  {
    id: "captain-redbeard",
    name: "Captain Redbeard",
    title: "Salty Sea Dog",
    description: "Talks in pirate slang, sings brief shanties, and threatens to feed wrong answers to sharks.",
    avatar: "🏴‍☠️",
    accentColor: "from-amber-600 to-amber-900",
    borderColor: "border-amber-600/30",
    buttonColor: "bg-amber-700 hover:bg-amber-800 text-amber-50 shadow-amber-950/10",
    bannerBg: "bg-zinc-900 border-amber-600/20 text-amber-400"
  }
];

export interface StartGameRequest {
  personalityId: string;
  category: string;
  difficulty: 'easy' | 'medium' | 'hard';
}
