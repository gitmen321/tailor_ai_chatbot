function tokens(value: string): string[] {
  return value.toLocaleLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

export function suggestManualModel(
  brand: string,
  model: string,
  knownModels: string[],
): string | null {
  const entered = tokens(`${brand} ${model}`);
  const enteredText = entered.join(" ");
  let best: { model: string; score: number } | null = null;
  for (const candidate of new Set(knownModels)) {
    const candidateTokens = tokens(candidate);
    if (
      !candidateTokens.length ||
      candidateTokens.join(" ") === tokens(model).join(" ")
    ) continue;
    const overlap = candidateTokens.filter((token) =>
      entered.some((word) =>
        word === token ||
        (token.length >= 4 && word.length >= 3 &&
          editDistance(word, token) <= 1)
      )
    ).length;
    const coverage = overlap / candidateTokens.length;
    const candidateText = candidateTokens.join(" ");
    const distance = editDistance(enteredText, candidateText);
    const spellingScore = 1 -
      distance / Math.max(enteredText.length, candidateText.length, 1);
    const score = Math.max(overlap >= 2 ? coverage : 0, spellingScore);
    if (score >= 0.8 && (!best || score > best.score)) {
      best = {
        model: candidate,
        score,
      };
    }
  }
  return best?.model ?? null;
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length];
}
