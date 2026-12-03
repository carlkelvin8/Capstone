/**
 * Question generation for Quest Run (practice mode).
 * Pure and seedable so behaviour is deterministic in tests.
 * Practice mode never awards XP; authoritative grading stays in the assessment engine.
 */

export type RunSubject = "math" | "science" | "english";
export type RunDifficulty = "easy" | "hard";

export interface GeneratedRunQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  difficulty: RunDifficulty;
  topic: string;
  explanation: string;
}

interface BankItem {
  prompt: string;
  answer: string;
  wrong: [string, string, string];
  explanation: string;
}

export function detectRunSubject(subjectName: string): RunSubject {
  const name = subjectName.toLowerCase();
  if (name.includes("sci") || name.includes("bio") || name.includes("nature")) {
    return "science";
  }
  if (
    name.includes("eng") ||
    name.includes("lang") ||
    name.includes("read") ||
    name.includes("literature")
  ) {
    return "english";
  }
  return "math";
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SCIENCE_EASY: BankItem[] = [
  {
    prompt: "What gives plants the energy to make their food?",
    answer: "Sunlight",
    wrong: ["Moonlight", "Wind", "Sand"],
    explanation: "Plants use sunlight to make food through photosynthesis.",
  },
  {
    prompt: "Which of these is a living thing?",
    answer: "Oak tree",
    wrong: ["Rock", "Cloud", "River"],
    explanation: "Trees grow, need energy, and reproduce, so they are alive.",
  },
  {
    prompt: "Animals that eat only plants are called…",
    answer: "Herbivores",
    wrong: ["Carnivores", "Omnivores", "Predators"],
    explanation: "Herbivores eat plants only.",
  },
  {
    prompt: "Which planet do we live on?",
    answer: "Earth",
    wrong: ["Mars", "Venus", "Jupiter"],
    explanation: "We live on planet Earth.",
  },
  {
    prompt: "At what temperature (°C) does water freeze?",
    answer: "0",
    wrong: ["10", "50", "100"],
    explanation: "Water freezes into ice at 0 °C.",
  },
];

const SCIENCE_HARD: BankItem[] = [
  {
    prompt: "Which gas do plants take in for photosynthesis?",
    answer: "Carbon dioxide",
    wrong: ["Oxygen", "Nitrogen", "Helium"],
    explanation: "Plants absorb carbon dioxide and release oxygen.",
  },
  {
    prompt: "What is it called when liquid water turns into water vapor?",
    answer: "Evaporation",
    wrong: ["Condensation", "Freezing", "Melting"],
    explanation: "Evaporation is liquid turning into gas.",
  },
  {
    prompt: "In a food chain, which organism is the producer?",
    answer: "Grass",
    wrong: ["Rabbit", "Hawk", "Fox"],
    explanation: "Producers, like grass, make their own food from sunlight.",
  },
  {
    prompt: "Which plant part absorbs water from the soil?",
    answer: "Roots",
    wrong: ["Leaves", "Petals", "Seeds"],
    explanation: "Roots take in water and nutrients.",
  },
  {
    prompt: "Which force pulls objects toward the Earth?",
    answer: "Gravity",
    wrong: ["Friction", "Magnetism", "Buoyancy"],
    explanation: "Gravity pulls objects toward Earth's center.",
  },
  {
    prompt: "Animals that eat both plants and animals are called…",
    answer: "Omnivores",
    wrong: ["Herbivores", "Carnivores", "Producers"],
    explanation: "Omnivores eat both plants and animals.",
  },
];

const ENGLISH_EASY: BankItem[] = [
  {
    prompt: "Which word is a noun?",
    answer: "dragon",
    wrong: ["quickly", "jump", "bright"],
    explanation: "A noun names a person, place, or thing.",
  },
  {
    prompt: "Pick the opposite of “hot”.",
    answer: "cold",
    wrong: ["warm", "sunny", "spicy"],
    explanation: "Cold is the opposite of hot.",
  },
  {
    prompt: "What is the plural of “cat”?",
    answer: "cats",
    wrong: ["cates", "catz", "cat's"],
    explanation: "Add -s to make most nouns plural.",
  },
  {
    prompt: "Choose the correct word: She ___ to school.",
    answer: "goes",
    wrong: ["go", "going", "gone"],
    explanation: "With “she”, the verb takes -es: goes.",
  },
  {
    prompt: "Which word rhymes with “light”?",
    answer: "night",
    wrong: ["lift", "list", "line"],
    explanation: "Light and night share the same ending sound.",
  },
];

const ENGLISH_HARD: BankItem[] = [
  {
    prompt: "Which word is the verb in “The purple dragon soared high”?",
    answer: "soared",
    wrong: ["purple", "dragon", "high"],
    explanation: "A verb shows the action: soared.",
  },
  {
    prompt: "Choose the correct word: They ___ playing outside.",
    answer: "are",
    wrong: ["is", "am", "be"],
    explanation: "Use “are” with plural subjects like “they”.",
  },
  {
    prompt: "What does “enormous” mean?",
    answer: "Very large",
    wrong: ["Very small", "Very fast", "Very quiet"],
    explanation: "Enormous means extremely big.",
  },
  {
    prompt: "Which word is a synonym for “brave”?",
    answer: "courageous",
    wrong: ["fearful", "lazy", "quiet"],
    explanation: "Courageous and brave have similar meanings.",
  },
  {
    prompt: "Which mark ends this sentence? “Where are you going ___”",
    answer: "?",
    wrong: [".", ",", "!"],
    explanation: "A question ends with a question mark.",
  },
];

export function createQuestionFactory(subject: RunSubject, seed = Date.now()) {
  const rng = mulberry32(seed);
  const int = (min: number, max: number) =>
    min + Math.floor(rng() * (max - min + 1));

  function shuffle<T>(items: T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = copy[i] as T;
      copy[i] = copy[j] as T;
      copy[j] = tmp;
    }
    return copy;
  }

  function finalize(
    prompt: string,
    answer: string,
    wrong: string[],
    difficulty: RunDifficulty,
    topic: string,
    explanation: string
  ): GeneratedRunQuestion {
    const options = shuffle([answer, ...wrong.slice(0, 3)]);
    counter += 1;
    return {
      id: `${subject}-${counter}`,
      prompt,
      options,
      correctIndex: options.indexOf(answer),
      difficulty,
      topic,
      explanation,
    };
  }

  function numericWrong(answer: number, extra: number[]): string[] {
    const candidates = shuffle(
      [answer + 1, answer - 1, answer + 2, answer - 2, answer + 10, answer - 10, ...extra]
    );
    const picked: number[] = [];
    for (const value of candidates) {
      if (value >= 0 && value !== answer && !picked.includes(value)) {
        picked.push(value);
      }
      if (picked.length === 3) break;
    }
    let filler = answer + 3;
    while (picked.length < 3) {
      if (!picked.includes(filler) && filler !== answer) picked.push(filler);
      filler += 1;
    }
    return picked.map(String);
  }

  const queues = new Map<string, BankItem[]>();
  let counter = 0;
  let lastPrompt = "";

  function nextFromBank(difficulty: RunDifficulty, bank: BankItem[]) {
    const key = `${subject}-${difficulty}`;
    let queue = queues.get(key) ?? [];
    if (queue.length === 0) {
      queue = shuffle(bank);
      if (queue[queue.length - 1]?.prompt === lastPrompt && queue.length > 1) {
        queue.reverse();
      }
    }
    const item = queue.pop() as BankItem;
    queues.set(key, queue);
    lastPrompt = item.prompt;
    return finalize(
      item.prompt,
      item.answer,
      item.wrong,
      difficulty,
      subject === "science" ? "Science" : "English",
      item.explanation
    );
  }

  function nextMath(difficulty: RunDifficulty): GeneratedRunQuestion {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      if (difficulty === "easy") {
        const a = int(1, 9);
        const b = int(1, 9);
        const prompt = `${a} + ${b} = ?`;
        if (prompt === lastPrompt) continue;
        lastPrompt = prompt;
        return finalize(
          prompt,
          String(a + b),
          numericWrong(a + b, []),
          "easy",
          "Addition",
          `${a} + ${b} = ${a + b}`
        );
      }

      const variant = int(0, 2);
      if (variant === 0) {
        const a = int(6, 12);
        const b = int(6, 12);
        const prompt = `${a} × ${b} = ?`;
        if (prompt === lastPrompt) continue;
        lastPrompt = prompt;
        return finalize(
          prompt,
          String(a * b),
          numericWrong(a * b, [a * b + a, a * b - b]),
          "hard",
          "Multiplication",
          `${a} × ${b} = ${a * b}`
        );
      }
      if (variant === 1) {
        const a = int(25, 89);
        const b = int(25, 89);
        const prompt = `${a} + ${b} = ?`;
        if (prompt === lastPrompt) continue;
        lastPrompt = prompt;
        return finalize(
          prompt,
          String(a + b),
          numericWrong(a + b, [a + b + 20, a + b - 20]),
          "hard",
          "Two-digit addition",
          `${a} + ${b} = ${a + b}`
        );
      }
      const a = int(60, 99);
      const b = int(21, 59);
      const prompt = `${a} − ${b} = ?`;
      if (prompt === lastPrompt) continue;
      lastPrompt = prompt;
      return finalize(
        prompt,
        String(a - b),
        numericWrong(a - b, [a - b + 20, a - b - 20]),
        "hard",
        "Subtraction",
        `${a} − ${b} = ${a - b}`
      );
    }
    // Extremely unlikely fallback keeps the contract of always returning a question.
    return finalize("2 + 2 = ?", "4", ["3", "5", "6"], difficulty, "Addition", "2 + 2 = 4");
  }

  return {
    next(difficulty: RunDifficulty): GeneratedRunQuestion {
      if (subject === "science") {
        return nextFromBank(
          difficulty,
          difficulty === "easy" ? SCIENCE_EASY : SCIENCE_HARD
        );
      }
      if (subject === "english") {
        return nextFromBank(
          difficulty,
          difficulty === "easy" ? ENGLISH_EASY : ENGLISH_HARD
        );
      }
      return nextMath(difficulty);
    },
  };
}
