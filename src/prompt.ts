import { createInterface } from "readline";

const rl = createInterface({ input: process.stdin, output: process.stdout });

export function ask(question: string): Promise<string> {
  return new Promise((resolve) => rl.question(question, resolve));
}

export async function confirm(question: string, defaultYes = true): Promise<boolean> {
  const hint = defaultYes ? "[Y/n]" : "[y/N]";
  const answer = (await ask(`${question} ${hint} `)).trim().toLowerCase();
  if (answer === "") return defaultYes;
  return answer === "y" || answer === "yes";
}

export async function choose<T extends string>(question: string, options: T[]): Promise<T> {
  const hint = options.map((o, i) => `${i + 1}) ${o}`).join("  ");
  while (true) {
    const answer = (await ask(`${question}\n  ${hint}\n> `)).trim();
    const idx = parseInt(answer) - 1;
    if (idx >= 0 && idx < options.length) return options[idx] as T;
    const match = options.find((o) => o.toLowerCase().startsWith(answer.toLowerCase()));
    if (match) return match;
    console.log(`  Please enter a number 1–${options.length} or a partial match.`);
  }
}

export async function remapPath(
  originalPath: string,
  availableFolders: string[]
): Promise<string | null> {
  console.log(`\n  Path not found in target vault: "${originalPath}"`);
  console.log(`  Available folders:`);
  availableFolders.forEach((f, i) => console.log(`    ${i + 1}) ${f}`));
  console.log(`    s) Skip this setting`);
  const answer = (await ask(`  Remap to: `)).trim();
  if (answer.toLowerCase() === "s") return null;
  const idx = parseInt(answer) - 1;
  if (idx >= 0 && idx < availableFolders.length) return availableFolders[idx] ?? null;
  if (availableFolders.includes(answer)) return answer;
  return answer || null;
}

export function close() {
  rl.close();
}
