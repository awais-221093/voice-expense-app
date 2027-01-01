// System prompt for AI-generated spending insights. No RN imports.
import { z } from 'zod';

import { extractJson } from './schema';

interface SpendingSummary {
  period: string;
  totalExpenses: number;
  totalIncome: number;
  byCategory: { label: string; amount: number }[];
  bySource: { label: string; amount: number }[];
  entryCount: number;
}

export function buildInsightsPrompt(summary: SpendingSummary): {
  system: string;
  user: string;
} {
  const system = `You are a personal finance analyst. The user will give you a spending summary.
Return a JSON object with this exact shape:
{
  "headline": "One-sentence summary of their financial health this period",
  "sections": [
    {
      "title": "Section title",
      "emoji": "one emoji",
      "points": ["Insight 1", "Insight 2"]
    }
  ],
  "tips": ["Actionable tip 1", "Actionable tip 2", "Actionable tip 3"]
}

Include 3-5 sections covering: spending patterns, top categories, income vs expenses, and areas to watch.
Each section should have 2-3 concise bullet points.
Give 2-3 actionable tips at the end.
Use the PKR currency (Pakistani Rupee). Format amounts like "Rs 1,234".
Be specific with numbers from their data, not generic advice.
If there's very little data, say so and give what insights you can.`;

  const user = `Here is my spending data for ${summary.period}:

Total expenses: Rs ${summary.totalExpenses.toLocaleString()}
Total income: Rs ${summary.totalIncome.toLocaleString()}
Number of entries: ${summary.entryCount}

Spending by category:
${summary.byCategory.map((c) => `- ${c.label}: Rs ${c.amount.toLocaleString()}`).join('\n')}

Income by source:
${summary.bySource.length ? summary.bySource.map((s) => `- ${s.label}: Rs ${s.amount.toLocaleString()}`).join('\n') : '- No income recorded'}

Please analyze my spending and give me insights.`;

  return { system, user };
}

/** The model's reply is untrusted: missing lists become empty, anything else odd is rejected. */
const insightsSchema = z.object({
  headline: z.string(),
  sections: z.array(
    z.object({
      title: z.string(),
      emoji: z.string().catch(''),
      points: z.array(z.string()).catch([]),
    }),
  ),
  tips: z.array(z.string()).catch([]),
});

export type AiInsightsResponse = z.infer<typeof insightsSchema>;

export function parseInsightsResponse(raw: string): AiInsightsResponse | null {
  const r = insightsSchema.safeParse(extractJson(raw));
  return r.success ? r.data : null;
}
