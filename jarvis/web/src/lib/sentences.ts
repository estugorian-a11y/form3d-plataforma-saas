/** Parte en frases un texto que llega a trozos, para empezar a hablar antes de tenerlo entero. */
export class SentenceSplitter {
  private pending = "";

  push(delta: string): string[] {
    this.pending += delta;
    const sentences: string[] = [];
    for (;;) {
      const match = /^([\s\S]*?(?:[.!?…]+["»”)]*(?=\s)|\n))/.exec(this.pending);
      if (!match) return sentences;
      this.pending = this.pending.slice(match[0].length);
      if (match[0].trim()) sentences.push(match[0].trim());
    }
  }

  flush(): string[] {
    const rest = this.pending.trim();
    this.pending = "";
    return rest ? [rest] : [];
  }
}

/** Quita lo que no se debe leer en voz alta. */
export function speakable(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "un enlace")
    .replace(/^\s*(?:#{1,6}|[-*•]|>)\s+/gm, "")
    .replace(/[*_`~|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
