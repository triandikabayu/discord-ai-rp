export type TranscriptLine = {
  timestamp: number;
  speakerName: string;
  isAi: boolean;
  content: string;
};

export function formatTranscript(
  title: string,
  lines: readonly TranscriptLine[],
  format: "md" | "txt",
): string {
  const header = `# RP Transcript: ${title}\n\n`;
  const body = lines
    .map((line) => {
      const time = new Date(line.timestamp).toISOString();
      const speaker = line.isAi ? `${line.speakerName} (AI)` : line.speakerName;
      return format === "md" ? `- \`${time}\` **${speaker}:** ${line.content}` : `[${time}] ${speaker}: ${line.content}`;
    })
    .join("\n");
  return header + body + "\n";
}
