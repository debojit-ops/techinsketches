// Each kind of topic is taught in its own way. The planner picks the kind; the writer follows its shape; plain code checks it.
const has = (body, layout) => body.filter(s => s.layout === layout).length;

export const KINDS = {
  code: {
    name: 'Programming: a language feature, data structure or library used by writing code',
    body: [8, 14], reader: 'student', practice: true,
    shape: `Teach by code, the way a good programming tutorial does: a concept in a sentence or two, a tiny runnable example, what it prints, the next concept.
- Start with what it is and one line on why it exists. Then how to create it, how to read from it, how to change it, and how to loop over it or combine it, whichever fit the topic.
- At least 5 "code" sections. Each one shows ONE thing. Vary the data between examples and keep it real: marks, prices, names, steps.
- At least one "table" section of the main functions, methods or operators: the ones people use every week, 5 to 10 rows.
- For code that is not plain Python, NumPy or pandas (SQL, JavaScript, HTML, CSS, PyTorch, a terminal), use "sample" sections instead of "code": the code, then its result as a comment or a small text table. List the main functions or commands in a "compare" or "cards" section instead of a "table".
- One section on the mistakes that really happen with it, shown in code or in a "dos" section.
- One section on when to use it and what to use instead, only if a learner has a real choice.`,
    rules: b => [has(b, 'code') + has(b, 'sample') < 5 && 'Use at least 5 "code" sections ("sample" for other languages than Python), one concept each: this topic is learned by reading and running code.', !has(b, 'table') && !(has(b, 'sample') && (has(b, 'compare') || has(b, 'cards'))) && 'Add a "table" section with the main functions, methods or operators.'],
  },
  maths: {
    name: 'Maths or numerical: a formula, a measure, a method you calculate with',
    body: [6, 11], reader: 'student', practice: true,
    shape: `Teach it so the reader can calculate it on paper.
- First the question it answers, with a small real situation. Then the idea in plain words, before any symbol.
- At least 2 "worked" sections with small whole numbers: the first one simple, the second one a little harder or a special case. Show every step, skip nothing.
- Give the formula in a "worked" section, with every symbol explained.
- At least one "code" section that computes the same example, so the reader sees the same answer twice.
- Say what a big, small, zero or negative result means, and when the measure misleads.`,
    rules: b => [has(b, 'worked') < 2 && 'Use at least 2 "worked" sections: examples calculated step by step.', !has(b, 'code') && 'Add a "code" section that computes one of the worked examples.'],
  },
  algorithm: {
    name: 'Algorithm or coding-interview problem',
    body: [7, 12], reader: 'student', practice: true,
    shape: `Teach how to think of it, not only the answer.
- The problem with a small input and its expected output. Then the simple slow way and why it is slow.
- The key idea in one or two sentences. Then a dry run on a small input as a "flow" or "worked" section, showing how the values change at each step.
- The full solution in a "code" section, then its time and space cost and why.
- Edge cases, the usual bug, and one variation an interviewer asks next.`,
    rules: b => [has(b, 'code') + has(b, 'sample') < 2 && 'Use at least 2 "code" sections: the solution, and the slow way or an edge case.', !has(b, 'flow') && !has(b, 'worked') && 'Add a dry run on a small input as a "flow" or "worked" section.'],
  },
  puzzle: {
    name: 'Output puzzle: a short piece of code with a surprising result',
    body: [5, 9], reader: 'student', practice: true,
    shape: `Solve the puzzle line by line.
- What happens at each line, what the names point to, and why the result surprises people.
- The rule behind it, a second example of the same rule, and the correct way to write it.
- At least 2 "code" sections.`,
    rules: b => [has(b, 'code') < 2 && 'Use at least 2 "code" sections: the rule at work and the fixed version.'],
  },
  theory: {
    name: 'Theory: a concept to understand and explain (networks, databases, operating systems, machine learning ideas, tools and practices)',
    body: [7, 12], reader: 'student', practice: true,
    shape: `Teach it so the reader can explain it in an interview and recognise it at work.
- The problem it solves, a precise definition, its parts or types, and how it works step by step.
- One concrete example followed all the way through with real values (a real request, a real table row, real numbers).
- What goes wrong, the trade-offs, and where it is used.
- If it has commands, syntax, status codes, settings or types that people must know, show the important ones: a "compare", "table", "sample" or "cards" section, not only a description.`,
    rules: b => [!has(b, 'flow') && 'Add a "flow" section: how it works, step by step.', !['compare', 'cards', 'dos', 'table'].some(k => has(b, k)) && 'Add a section with its types, parts or trade-offs side by side.'],
  },
  system: {
    name: 'System design: designing or scaling a real service',
    body: [8, 13], reader: 'student', practice: true,
    shape: `Follow the order of a real design interview.
- Requirements (what it must do, how well), then a rough size estimate as a "worked" section with every step of the arithmetic.
- The API and the data that is stored, shown as "sample" sections. Then the main parts, and a "flow" of one request through them.
- The one or two hardest parts in depth, with the options and why you pick one. Then what breaks and how it survives.`,
    rules: b => [!has(b, 'flow') && 'Add a "flow" section: one request through the system.', !has(b, 'worked') && 'Add a "worked" section: the size estimate, step by step.', !has(b, 'sample') && 'Add a "sample" section: the API or the stored data.'],
  },
  versus: {
    name: 'A vs B: two things people mix up',
    body: [6, 11], reader: 'student', practice: true,
    shape: `Teach both, then the difference.
- What A is with an example, what B is with an example, using the SAME example for both.
- One "compare" section with the differences that change a decision. Then how to choose, with 2 or 3 real cases.
- If both can be shown in code, commands or messages, show them.`,
    rules: b => [!has(b, 'compare') && 'Add a "compare" section.'],
  },
  everyday: {
    name: 'Everyday tech: how something people use works, or a curious question',
    body: [5, 9], reader: 'beginner', practice: false,
    shape: `The reader knows nothing about computers. Start from the thing they already use.
- Explain with one everyday comparison, in an "idea" section titled exactly "One real world analogy".
- Then what really happens, step by step, in a "flow" section. Then the surprising part, the limits, and one common myth.`,
    rules: b => [!has(b, 'flow') && 'Add a "flow" section: what really happens, step by step.'],
  },
  career: {
    name: 'Career help: resumes, interviews, projects, roles',
    body: [5, 10], reader: 'beginner', practice: false,
    shape: `Show, don't advise. Everything must be usable today.
- What the person on the other side is looking for. Then the thing itself, built up part by part.
- At least 2 before-and-after examples or complete samples that can be copied and changed, in "sample" or "dos" sections.
- A checklist, and how it differs for someone with no experience.`,
    rules: b => [has(b, 'sample') + has(b, 'dos') < 2 && 'Use at least 2 "sample" or "dos" sections with real wording the reader can adapt.'],
  },
};
export const KIND_NAMES = Object.keys(KINDS);
/** What the kind asks for and the body does not have */
export const kindProblems = (kind, body) => KINDS[kind].rules(body).filter(Boolean);
