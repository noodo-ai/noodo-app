export const examples = [
  {
    label: 'Summarize a CSV',
    prompt: 'Summarize the attached CSV. Report the row count, explain the columns, and flag missing values where you can verify them. If there is no CSV attached, ask me to add one.',
  },
  {
    label: 'Build a summary table',
    prompt: 'Build a summary table from my data with a row count for each category. If the source table or category column is unclear, ask me which one to use.',
  },
  {
    label: 'Chart a trend',
    prompt: 'Make a line chart from my data showing the weekly total of a numeric metric. Ask me to choose the source, date column, or metric if any of them is unclear.',
  },
  {
    label: 'Create a blank table',
    prompt: 'Create a blank expense tracker with Date (date), Category (text), Description (text), and Amount (number) columns.',
  },
]
