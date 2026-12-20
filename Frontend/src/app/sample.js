// A written example, not real model output. The interface labels it as a sample.
export const SAMPLE = {
  question: 'Write a function that checks if a word is a palindrome.',
  answers: {
    gemini: {
      delay: 1500,
      pace: 62,
      text: `A palindrome reads the same in both directions. There are two ways to look at this.

**Short version**, easy to read:

\`\`\`js
const isPalindrome = (word) => {
  const clean = word.toLowerCase();
  return clean === [...clean].reverse().join("");
};
\`\`\`

**Faster version**, which stops at the first mismatch:

\`\`\`js
function isPalindrome(word) {
  const w = word.toLowerCase();
  for (let i = 0, j = w.length - 1; i < j; i++, j--) {
    if (w[i] !== w[j]) return false;
  }
  return true;
}
\`\`\`

Use the first for everyday code and the second for very long strings. Neither ignores spaces or punctuation, so clean the text first if you want to check whole phrases.`,
    },
    mistral: {
      delay: 900,
      pace: 34,
      text: `Reverse it and compare:

\`\`\`js
const isPalindrome = (word) =>
  word === word.split("").reverse().join("");
\`\`\`

\`isPalindrome("level")\` returns \`true\`. Done.`,
    },
    cohere: {
      delay: 1900,
      pace: 58,
      text: `Here is a function that handles capital letters, spaces and punctuation:

\`\`\`js
function isPalindrome(text) {
  const clean = text.toLowerCase().replace(/[^a-z0-9]/g, "");
  let left = 0;
  let right = clean.length - 1;

  while (left < right) {
    if (clean[left++] !== clean[right--]) return false;
  }
  return true;
}
\`\`\`

How it works:

1. Lowercase the text and remove anything that is not a letter or digit.
2. Compare characters from both ends, moving inwards.
3. Return \`false\` on the first mismatch.

| Input | Result |
|---|---|
| \`"Level"\` | \`true\` |
| \`"A man, a plan, a canal: Panama"\` | \`true\` |
| \`"hello"\` | \`false\` |

It runs in linear time.`,
    },
  },
  scores: {
    gemini: {
      score: 8.6,
      reasoning:
        'Two correct versions with a clear note on when to use each. It points out the punctuation limit but leaves fixing it to the reader.',
    },
    mistral: {
      score: 6.2,
      reasoning:
        'Correct for lowercase words and very quick to read. It treats “Level” as not a palindrome and never mentions that limit.',
    },
    cohere: {
      score: 9.1,
      reasoning:
        'Handles capitals, spaces and punctuation in one function, explains each step and shows test cases that cover the edge cases.',
    },
  },
}
