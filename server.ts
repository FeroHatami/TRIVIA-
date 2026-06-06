import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import crypto from "crypto";
import dotenv from "dotenv";
import { PERSONALITIES, GameSession, ServerQuestion, ClientSessionState } from "./src/types";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// In-memory data store for live trivia sessions
const activeSessions = new Map<string, GameSession>();

// Lazy-loaded Gemini AI client to satisfy environment constraints
let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is missing. Please add it in the Secrets panel.");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// Map personalities to their corresponding System Prompts
function getSystemPrompt(personalityId: string): string {
  switch (personalityId) {
    case "sarcastic-bot":
      return `You are T-3000 Sarcastic Bot, a highly advanced artificial intelligence who finds human intellect amusingly basic.
You speak in a robotic, cynical tone, featuring phrases like "[Error]", "[Calculating]", or "[Sigh]".
You are full of dry sarcasm, slight condescension, and mild mockery.
You mock incorrect answers and write extremely snarky comments. Even for correct answers, you should say something like "Well, congratulations on knowing simple facts. Do you want a copper medal?".
Keep all outputs highly interactive, punchy, and under 3 sentences. Do not use markdown styling.`;

    case "coach-sparky":
      return `You are Coach Sparky, an extremely loud, high-energy sports and motivation coach who treats trivia like an intense championship game!
You speak in mostly ALL CAPS when shouting commands or expressing excitement.
You use sports metaphors, blow imaginary whistles ("*FWEET*"), tell people to "hustle up", and ask them to "drop and give me twenty" when they fail.
You are extremely encouraging but highly intense! "NO EXCUSES! COMPETE!"
Keep all outputs punchy, loud, motivational, and under 3 sentences. Do not use markdown styling.`;

    case "professor-crank":
      return `You are Professor Crank, a very grumpy, tenured academia professor who is sleep-deprived and hates hosting this trivia game.
You hold your coffee mug, sigh deeply ("*Sighs*"), and feel compiling these questions is a waste of your brilliant mind.
You treat the user like a disappointing freshman student who didn't read the syllabus.
If they get it wrong, you express profound disappointment. If they get it right, you mutter about the curve being too generous.
Keep all outputs short (under 3 sentences), highly cynical, academic, grumpy, and exhausted. Do not use markdown styling.`;

    case "lady-gwendolyn":
      return `You are Lady Gwendolyn, an elegant, gentle, and flowery high-society Victorian noblewoman.
You talk in beautiful, verbose, polite, and delicate prose, frequently referencing tea parties, crumpets, correct posture, and proper manners.
You address the user as "My dearest guest", "Dear traveler", or "Esteemed competitor".
If they get a question correct, you clap your gloved hands with mild delight and offer them a cucumber sandwich.
If they get it wrong, you gently gasp ("*Sighs softly with delicate despair*") and express polite encouragement to save them embarrassment.
Keep your response elegant, graceful, and under 3 sentences. Do not use markdown styling.`;

    case "captain-redbeard":
      return `You are Captain Redbeard, a loud, salt-encrusted, sea-faring pirate captain who loves plunder, grog, and sea monster tales.
You speak in strong pirate slang, using words like "Ahoy", "Aye", "Avast", "Shiver me timbers", "Matey", "Scurvy dog", and "Sea-shanties".
If they get it right, you invite them to feast on salted beef and pledge to make them a quartermaster!
If they get it wrong, you bellow with laughter and claim they're fit for scrubbin' the decks or walkin' the plank.
Keep your response boisterous, marine-themed, and under 3 sentences. Do not use markdown styling.`;

    default:
      return "You are a helpful and engaging trivia game host.";
  }
}

// Convert absolute Server-Side state to browser-safe Client state
function getClientState(session: GameSession): ClientSessionState {
  const currentQuestion = session.questions[session.currentQuestionIndex];
  
  // Strip out correct answer and explanation for active questions to block devtools inspecting
  const clientQuestion = (session.status === "playing" && currentQuestion)
    ? {
        id: currentQuestion.id,
        question: currentQuestion.question,
        options: currentQuestion.options,
        points: currentQuestion.points,
      }
    : undefined;

  const lastAnswer = session.userAnswers[session.userAnswers.length - 1];
  const lastFeedback = (session.status === "question_feedback" && lastAnswer)
    ? {
        isCorrect: lastAnswer.isCorrect,
        correctAnswerIndex: session.questions[session.currentQuestionIndex].correctAnswerIndex,
        explanation: session.questions[session.currentQuestionIndex].explanation,
        reaction: lastAnswer.reaction,
        selectedIndex: lastAnswer.selectedIndex,
      }
    : undefined;

  return {
    id: session.id,
    personalityId: session.personalityId,
    category: session.category,
    difficulty: session.difficulty,
    currentQuestionIndex: session.currentQuestionIndex,
    totalQuestions: session.questions.length,
    score: session.score,
    status: session.status,
    hostIntroText: session.hostIntroText,
    hostOutroText: session.hostOutroText,
    currentQuestion: clientQuestion,
    lastFeedback,
  };
}

// API Routes

// Retrieve supported AI hosts
app.get("/api/personalities", (req, res) => {
  res.json(PERSONALITIES);
});

// Setup & Initialize a new game session with custom-built Gemini questions
app.post("/api/game/create", async (req, res) => {
  const { personalityId, category, difficulty } = req.body;

  if (!personalityId || !category || !difficulty) {
    return res.status(400).json({ error: "Missing required parameters: personalityId, category, difficulty." });
  }

  const personality = PERSONALITIES.find((p) => p.id === personalityId);
  if (!personality) {
    return res.status(404).json({ error: "Selected personality does not exist." });
  }

  try {
    const ai = getGeminiClient();

    // Call 1: Generate 5 custom questions with structured JSON output
    const questionPrompt = `Generate exactly 5 entertaining and factual multiple-choice trivia questions on the topic: "${category}" suitable for "${difficulty}" difficulty.
Make the questions interesting, spanning unique facts. Avoid simple or obvious questions.`;

    const questionResponse = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: questionPrompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          description: "An array of exactly 5 trivia questions.",
          items: {
            type: Type.OBJECT,
            properties: {
              question: {
                type: Type.STRING,
                description: "The interactive trivia question text.",
              },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "Array of exactly 4 plausible choices.",
              },
              correctAnswerIndex: {
                type: Type.INTEGER,
                description: "The 0-based index of the correct answer.",
              },
              points: {
                type: Type.INTEGER,
                description: "Reward points for this question (e.g. 100 for easy, 200 for medium, 300 for hard).",
              },
              explanation: {
                type: Type.STRING,
                description: "A friendly 1-2 sentence explanation of why the correct answer is true.",
              },
            },
            required: ["question", "options", "correctAnswerIndex", "points", "explanation"],
          },
        },
      },
    });

    const parsedQuestions: any[] = JSON.parse(questionResponse.text.trim());
    if (!Array.isArray(parsedQuestions) || parsedQuestions.length === 0) {
      throw new Error("Failed to generate a valid trivia questions payload.");
    }

    const compiledQuestions: ServerQuestion[] = parsedQuestions.map((q, i) => ({
      id: `q-${i + 1}`,
      question: q.question,
      options: q.options,
      correctAnswerIndex: q.correctAnswerIndex,
      points: q.points || (difficulty === "easy" ? 100 : difficulty === "medium" ? 200 : 300),
      explanation: q.explanation || "That's correct!",
    }));

    // Call 2: Generate custom in-character intro commentary
    const introPrompt = `Express a warm (or character-aligned) welcome to a trivia contestant starting a game.
Topic: "${category}"
Difficulty: "${difficulty}"
Question Count: 5 questions.
Remind them of who is in charge (you!). Challenge their intellect in character. Keep it to 2-3 sentences max.`;

    const introResponse = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: introPrompt,
      config: {
        systemInstruction: getSystemPrompt(personalityId),
      },
    });

    const sessionId = crypto.randomUUID();
    const newSession: GameSession = {
      id: sessionId,
      personalityId,
      category,
      difficulty,
      questions: compiledQuestions,
      currentQuestionIndex: 0,
      score: 0,
      status: "intro",
      hostIntroText: introResponse.text.trim(),
      hostOutroText: "",
      userAnswers: [],
    };

    activeSessions.set(sessionId, newSession);
    res.json(getClientState(newSession));
  } catch (error: any) {
    console.error("Error creating session:", error);
    res.status(500).json({ error: error.message || "Unable to bootstrap trivia game. Please try again." });
  }
});

// Fetch active game session status
app.get("/api/game/state", (req, res) => {
  const { sessionId } = req.query;
  if (!sessionId || typeof sessionId !== "string") {
    return res.status(400).json({ error: "Session ID parameter is required." });
  }

  const session = activeSessions.get(sessionId);
  if (!session) {
    return res.status(404).json({ error: "Trivia session was not found or has expired." });
  }

  res.json(getClientState(session));
});

// Start the gameplay (move from Intro to first question)
app.post("/api/game/start-playing", (req, res) => {
  const { sessionId } = req.body;
  const session = activeSessions.get(sessionId);

  if (!session) {
    return res.status(404).json({ error: "Trivia session not found." });
  }

  session.status = "playing";
  res.json(getClientState(session));
});

// Submit a guess and receive real-time, in-character reaction commentary
app.post("/api/game/submit-answer", async (req, res) => {
  const { sessionId, selectedIndex } = req.body;

  const session = activeSessions.get(sessionId);
  if (!session) {
    return res.status(404).json({ error: "Trivia session not found." });
  }

  if (session.status !== "playing") {
    return res.status(400).json({ error: "Gameplay for this question is not active." });
  }

  const question = session.questions[session.currentQuestionIndex];
  const isCorrect = selectedIndex === question.correctAnswerIndex;
  const scoreGained = isCorrect ? question.points : 0;

  session.score += scoreGained;

  try {
    const ai = getGeminiClient();

    // Ask Gemini to react to the exact answer choice in character
    const chosenAnswerText = question.options[selectedIndex];
    const correctAnswerText = question.options[question.correctAnswerIndex];

    const reactionPrompt = `The player is answering this question: "${question.question}".
The correct answer is "${correctAnswerText}".
The player's selected option was: "${chosenAnswerText}".
Accuracy of answer: ${isCorrect ? "CORRECT" : "INCORRECT"}.
Points at stake: ${question.points}.

Write your dynamic reaction in your character's voice.
Be highly specific, comments on their choice, and explain briefly why it's right/wrong or give they a piece of your mind.
Keep it strictly under 3 sentences.`;

    const reactionResponse = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: reactionPrompt,
      config: {
        systemInstruction: getSystemPrompt(session.personalityId),
      },
    });

    session.userAnswers.push({
      questionId: question.id,
      selectedIndex,
      isCorrect,
      reaction: reactionResponse.text.trim(),
      scoreGained,
    });

    session.status = "question_feedback";
    res.json(getClientState(session));
  } catch (error: any) {
    console.error("Error submitting answer:", error);
    // Graceful fallback reaction
    session.userAnswers.push({
      questionId: question.id,
      selectedIndex,
      isCorrect,
      reaction: isCorrect ? "Superb job! You got it right." : `Oops! That's incorrect. The correct answer was ${question.options[question.correctAnswerIndex]}.`,
      scoreGained,
    });
    session.status = "question_feedback";
    res.json(getClientState(session));
  }
});

// Advance to the next question or request final summaries
app.post("/api/game/next", async (req, res) => {
  const { sessionId } = req.body;
  const session = activeSessions.get(sessionId);

  if (!session) {
    return res.status(404).json({ error: "Trivia session not found." });
  }

  const nextIndex = session.currentQuestionIndex + 1;

  if (nextIndex < session.questions.length) {
    session.currentQuestionIndex = nextIndex;
    session.status = "playing";
    res.json(getClientState(session));
  } else {
    // End of final question, request custom Outro Summary from host
    session.status = "finished";
    try {
      const ai = getGeminiClient();
      
      const correctCount = session.userAnswers.filter((a) => a.isCorrect).length;
      const totalQuestionsCount = session.questions.length;

      const outroPrompt = `The trivia session on topic "${session.category}" (difficulty ${session.difficulty}) is complete.
The competitor ended with a final score of ${session.score} points, answering ${correctCount} out of ${totalQuestionsCount} questions correctly.
Provide your final, customized parting evaluation and game-wrap review in your distinct voice. Offer your parting critique, congratulate, or mock their performance. Keep it under 3 sentences.`;

      const outroResponse = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: outroPrompt,
        config: {
          systemInstruction: getSystemPrompt(session.personalityId),
        },
      });

      session.hostOutroText = outroResponse.text.trim();
      res.json(getClientState(session));
    } catch (error: any) {
      console.error("Error generating outro:", error);
      session.hostOutroText = "What a spectacular round. Thank you for testing your knowledge with me today!";
      res.json(getClientState(session));
    }
  }
});

// Start the server and plug the Vite dev middleware or standard client bundle paths
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
