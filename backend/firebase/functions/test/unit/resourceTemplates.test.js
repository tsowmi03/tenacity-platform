"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const zlib = require("node:zlib");

const {
  RESOURCE_BUILDERS,
  buildResourceDocx,
} = require("../../src/resources/builder");

function zipEntries(buffer) {
  const eocdSig = 0x06054b50;
  let eocdOffset = -1;
  for (let offset = buffer.length - 22; offset >= 0; offset -= 1) {
    if (buffer.readUInt32LE(offset) === eocdSig) {
      eocdOffset = offset;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error("ZIP end of central directory not found");

  const entryCount = buffer.readUInt16LE(eocdOffset + 10);
  const centralDirOffset = buffer.readUInt32LE(eocdOffset + 16);
  const entries = new Map();
  let cursor = centralDirOffset;

  for (let i = 0; i < entryCount; i += 1) {
    assert.equal(buffer.readUInt32LE(cursor), 0x02014b50);
    const method = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const fileNameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);
    const name = buffer
      .subarray(cursor + 46, cursor + 46 + fileNameLength)
      .toString("utf8");

    entries.set(name, { compressedSize, localHeaderOffset, method, name });
    cursor += 46 + fileNameLength + extraLength + commentLength;
  }

  return entries;
}

function extractZipEntry(buffer, name) {
  const entries = zipEntries(buffer);
  const entry = entries.get(name);
  if (!entry) throw new Error(`ZIP entry not found: ${name}`);
  const localOffset = entry.localHeaderOffset;
  assert.equal(buffer.readUInt32LE(localOffset), 0x04034b50);
  const fileNameLength = buffer.readUInt16LE(localOffset + 26);
  const extraLength = buffer.readUInt16LE(localOffset + 28);
  const dataOffset = localOffset + 30 + fileNameLength + extraLength;
  const compressed = buffer.subarray(dataOffset, dataOffset + entry.compressedSize);
  if (entry.method === 0) return compressed;
  if (entry.method === 8) return zlib.inflateRawSync(compressed);
  throw new Error(`Unsupported ZIP compression method: ${entry.method}`);
}

function extractXmlText(buffer, name) {
  return extractZipEntry(buffer, name)
    .toString("utf8")
    .replace(/<[^>]+>/g, "");
}

const question = {
  number: 1,
  stem: "Solve x + 4 = 9.",
  marks: 1,
  workingLines: 2,
  parts: null,
};

const samples = {
  "diagnostic-test": {
    title: "Number Diagnostic",
    subject: "maths",
    year: 8,
    topics: ["Linear equations"],
    totalMarks: 1,
    instructions: "Answer all questions.",
    questions: [{ ...question, subTopic: "Linear equations", type: "calculation", options: null }],
    answers: [{ questionNumber: 1, subTopic: "Linear equations", answer: "x = 5", note: "Subtract 4." }],
  },
  "mixed-review": {
    title: "Algebra Mixed Review",
    subject: "maths",
    year: 8,
    topics: ["Equations"],
    totalMarks: 1,
    sections: [{ topic: "Equations", questions: [question] }],
    answers: [{ questionNumber: 1, partLabel: null, answer: "x = 5" }],
  },
  worksheet: {
    title: "Linear Equations Worksheet",
    subject: "maths",
    year: 8,
    topic: "Linear equations",
    totalMarks: 1,
    questions: [question],
    answers: [{ questionNumber: 1, partLabel: null, answer: "x = 5" }],
  },
  "study-guide": {
    title: "Algebra Study Guide",
    subject: "maths",
    year: 8,
    topics: ["Equations"],
    sections: [
      {
        title: "Solving Equations",
        summary: "Keep equations balanced.",
        keyPoints: ["Do the same operation to both sides."],
        formulas: [{ name: "Balance", formula: "left = right", note: "Maintain equality." }],
        definitions: [{ term: "Equation", definition: "A statement that two expressions are equal." }],
      },
    ],
    quickReference: [{ concept: "Inverse operations", summary: "Undo addition with subtraction." }],
  },
  "annotation-task": {
    title: "Persuasive Language Annotation",
    subject: "english",
    year: 8,
    passageTitle: "The Last Bell",
    passageAuthor: null,
    passageSource: null,
    passageText: "The bell rang across the empty courtyard.",
    contextNote: "Original practice passage.",
    tasks: [{ number: 1, instruction: "Identify one image.", type: "identify", marks: 1, focusQuote: null, responseLines: 2 }],
    markingGuide: [{ taskNumber: 1, suggestedResponse: "The bell image creates closure.", markingCriteria: ["Identifies an image."] }],
  },
  "essay-scaffold": {
    title: "Persuasive Essay Scaffold",
    subject: "english",
    year: 8,
    essayType: "Persuasive essay",
    essayQuestion: "Should homework be limited?",
    targetWordCount: 600,
    sections: [{ name: "Introduction", purpose: "Set up the argument.", suggestedWordCount: 80, prompts: ["What is your contention?"], sentenceStarters: ["This essay argues..."], planningLines: 2 }],
    vocabularyBank: ["therefore", "however"],
    generalGuidance: ["Use clear topic sentences."],
  },
  "practice-paper": {
    title: "Algebra Practice Paper",
    subject: "maths",
    year: 8,
    focus: "Linear equations",
    totalMarks: 1,
    timeAllowed: "20 minutes",
    instructions: ["Answer all questions."],
    sections: [{ title: "Section A", instructions: "Show working.", questions: [question] }],
    answers: [{ questionNumber: 1, partLabel: null, answer: "x = 5", marks: 1 }],
  },
  "topic-booklet": {
    title: "Linear Equations Booklet",
    subject: "maths",
    year: 8,
    topic: "Linear equations",
    learningObjectives: ["Solve one-step equations."],
    nesaOutcomes: null,
    subTopics: [
      {
        title: "One-step equations",
        explanation: "Use inverse operations.",
        definitions: [{ term: "Inverse", definition: "An operation that reverses another." }],
        workedExamples: [{ title: "Example 1", steps: [{ working: "x + 4 = 9", explanation: "Start with the equation." }] }],
        tip: "Keep both sides balanced.",
        commonMistake: "Changing one side only.",
        practiceQuestions: [question],
      },
    ],
    endQuiz: { sections: [{ title: "Quiz", instructions: "Complete independently.", questions: [{ ...question, number: 2 }] }] },
    answers: {
      subTopicAnswers: [
        { subTopicTitle: "One-step equations", questionNumber: 1, partLabel: null, answer: "x = 5" },
      ],
      endQuizAnswers: [
        { section: "Quiz", questionNumber: 2, partLabel: null, answer: "x = 5" },
      ],
    },
  },
  custom: {
    title: "Custom Revision Resource",
    subject: "maths",
    year: 8,
    resourceType: "custom",
    topic: "Equations",
    blocks: [
      { type: "heading", text: "Quick Revision" },
      { type: "paragraph", text: "Balance both sides." },
      { type: "noteBox", title: "Tip", text: "Check your answer by substitution." },
      { type: "table", headers: ["Step", "Action"], rows: [["1", "Subtract 4"]] },
    ],
  },
};

const englishMarkingSamples = {
  "practice-paper": {
    title: "Persuasive Practice Paper",
    subject: "english",
    year: 8,
    focus: "Persuasive language",
    totalMarks: 2,
    timeAllowed: "20 minutes",
    instructions: ["Answer in full sentences."],
    sections: [{ title: "Section A", instructions: "Short responses.", questions: [question] }],
    markingGuide: [{ questionNumber: 1, partLabel: null, suggestedResponse: "Explains the technique.", markingCriteria: ["Names a technique."], marks: 2 }],
  },
  "diagnostic-test": {
    title: "Reading Diagnostic",
    subject: "english",
    year: 8,
    topics: ["Inference"],
    totalMarks: 2,
    instructions: "Answer all questions.",
    questions: [{ ...question, subTopic: "Inference", type: "short-answer", options: null }],
    markingGuide: [{ questionNumber: 1, subTopic: "Inference", suggestedResponse: "Makes a supported inference.", markingCriteria: ["Uses textual evidence."] }],
  },
  "mixed-review": {
    title: "English Mixed Review",
    subject: "english",
    year: 8,
    topics: ["Persuasive language"],
    totalMarks: 2,
    sections: [{ topic: "Persuasive language", questions: [question] }],
    markingGuide: [{ questionNumber: 1, topic: "Persuasive language", suggestedResponse: "Identifies a technique.", markingCriteria: ["Explains audience effect."] }],
  },
  "topic-booklet": {
    title: "Persuasive Techniques Booklet",
    subject: "english",
    year: 8,
    topic: "Persuasive techniques",
    learningObjectives: ["Identify persuasive techniques."],
    subTopics: [
      {
        title: "Rhetorical questions",
        explanation: "Rhetorical questions prompt readers to consider an idea.",
        definitions: [{ term: "Rhetorical question", definition: "A question asked for effect." }],
        modelAnalysis: [{ quote: "Why wait?", technique: "Rhetorical question", effect: "Challenges the audience to act now." }],
        exemplarParagraph: "The writer opens with a rhetorical question to unsettle the reader.",
        tip: "Link each technique to audience effect.",
        commonMistake: "Listing a technique without explaining effect.",
        practiceQuestions: [question],
      },
    ],
    endQuiz: { sections: [{ title: "Quiz", instructions: "Complete independently.", questions: [{ ...question, number: 2 }] }] },
    markingGuide: [
      { section: "Rhetorical questions", questionNumber: 1, suggestedResponse: "Identifies the technique.", markingCriteria: ["Names the technique."] },
      { section: "Quiz", questionNumber: 2, suggestedResponse: "Explains the effect.", markingCriteria: ["Explains audience positioning."] },
    ],
  },
};

const expectedText = {
  "diagnostic-test": /Gap Analysis/,
  "mixed-review": /Equations/,
  "study-guide": /Quick Reference/,
  "annotation-task": /Answer Guide - Tutor Copy/,
  "essay-scaffold": /Vocabulary Bank/,
  "practice-paper": /Mark Scheme/,
  "topic-booklet": /End of Topic Quiz/,
  worksheet: /Questions/,
  custom: /Quick Revision/,
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

describe("resource template dispatcher", () => {
  it("registers every exposed backend resource type", () => {
    assert.deepEqual(Object.keys(RESOURCE_BUILDERS).sort(), [
      "annotation-task",
      "custom",
      "diagnostic-test",
      "essay-scaffold",
      "mixed-review",
      "practice-paper",
      "study-guide",
      "topic-booklet",
      "worksheet",
    ]);
  });

  for (const [resourceType, sample] of Object.entries(samples)) {
    it(`builds a branded ${resourceType} DOCX`, async () => {
      const buffer = await buildResourceDocx(resourceType, sample, {
        studentName: "Mei Tanaka",
        subject: sample.subject,
        year: sample.year,
      });

      assert.ok(Buffer.isBuffer(buffer));
      assert.equal(buffer.subarray(0, 2).toString("utf8"), "PK");
      assert.ok(buffer.length > 9000);
      const documentText = extractXmlText(buffer, "word/document.xml");
      assert.match(documentText, expectedText[resourceType]);
      assert.ok(documentText.length > 50);
    });
  }

  it("adds a live table of contents to booklets and study guides with more than three sections", async () => {
    const included = ["topic-booklet", "study-guide"];
    const excluded = Object.keys(samples).filter((resourceType) => !included.includes(resourceType));
    // Enough sections that each lists at least four: three or fewer go
    // without a contents page (RES-40).
    const navigable = {
      "topic-booklet": {
        ...samples["topic-booklet"],
        subTopics: [0, 1].map((i) => ({ ...samples["topic-booklet"].subTopics[0], title: `Skill ${i + 1}` })),
      },
      "study-guide": {
        ...samples["study-guide"],
        sections: [0, 1, 2, 3].map((i) => ({ ...samples["study-guide"].sections[0], title: `Part ${i + 1}` })),
      },
    };

    for (const resourceType of included) {
      const sample = navigable[resourceType];
      const buffer = await buildResourceDocx(resourceType, sample, {
        studentName: "Mei Tanaka",
        subject: sample.subject,
        year: sample.year,
        answerMode: "answers",
      });
      const xml = extractZipEntry(buffer, "word/document.xml").toString("utf8");
      const settings = extractZipEntry(buffer, "word/settings.xml").toString("utf8");

      assert.match(xml, /<w:instrText[^>]*>TOC \\h \\o &quot;1-2&quot;<\/w:instrText>/, resourceType);
      assert.match(xml, /<w:pStyle w:val="Heading1"\/>/);
      assert.match(extractXmlText(buffer, "word/document.xml"), /Contents/);
      assert.match(settings, /<w:updateFields\/>/);

      // RES-124. LibreOffice, which makes the PDF preview, rebuilds the list
      // from outline levels and printed an empty Contents page without them.
      const styles = extractZipEntry(buffer, "word/styles.xml").toString("utf8");
      const style = (id) => styles.match(new RegExp(`<w:style [^>]*w:styleId="${id}".*?</w:style>`, "s"))?.[0] || "";
      assert.match(style("Heading1"), /<w:outlineLvl w:val="0"\/>/, `${resourceType} Heading 1 outline level`);
      assert.match(style("Heading2"), /<w:outlineLvl w:val="1"\/>/, `${resourceType} Heading 2 outline level`);
      // The rebuilt entries take these styles: page numbers at a dotted right tab.
      assert.match(style("TOC1"), /<w:tab w:val="right" w:pos="9026" w:leader="dot"\/>/);
      assert.match(style("TOC2"), /<w:ind w:left="360"\/>/);
    }

    for (const resourceType of excluded) {
      const sample = samples[resourceType];
      const buffer = await buildResourceDocx(resourceType, sample, {
        studentName: "Mei Tanaka",
        subject: sample.subject,
        year: sample.year,
      });
      const xml = extractZipEntry(buffer, "word/document.xml").toString("utf8");
      assert.doesNotMatch(xml, /<w:instrText[^>]*>TOC/);
    }
  });

  it("leaves out a contents page for three or fewer sections (RES-40)", async () => {
    const short = {
      // Questions and Answers.
      worksheet: [samples.worksheet, "maths"],
      // One sub-topic, the quiz and Answers; the quiz's sub-heading is not a section.
      "topic-booklet": [samples["topic-booklet"], "maths"],
    };
    for (const [resourceType, [sample, subject]] of Object.entries(short)) {
      const buffer = await buildResourceDocx(resourceType, sample, {
        studentName: "Mei Tanaka",
        subject,
        year: sample.year,
        answerMode: "answers",
      });
      const xml = extractZipEntry(buffer, "word/document.xml").toString("utf8");
      assert.doesNotMatch(xml, /<w:instrText[^>]*>TOC/, resourceType);
      assert.doesNotMatch(extractXmlText(buffer, "word/document.xml"), /Contents/, resourceType);
    }

    // An English worksheet with a stimulus booklet has three sections too.
    const reading = {
      title: "Reading Worksheet", subject: "english", year: 10, topic: "Growing up", totalMarks: 2,
      stimulus: [{ label: "Text 1", textType: "poem", title: "A Sourced Poem", author: "Real Poet", source: "Wikisource (https://en.wikisource.org/wiki/x)", body: "line one\nline two" }],
      questions: [{ number: 1, stem: "Analyse Text 1.", marks: 2, workingLines: 4, parts: null }],
      markingGuide: [{ questionNumber: 1, partLabel: null, suggestedResponse: "Explains the technique.", markingCriteria: ["Names a technique."], marks: 2 }],
    };
    const buffer = await buildResourceDocx("worksheet", reading, { studentName: "Mei Tanaka", subject: "english", year: 10, answerMode: "answers" });
    assert.doesNotMatch(extractZipEntry(buffer, "word/document.xml").toString("utf8"), /<w:instrText[^>]*>TOC/);
  });

  describe("page breaks (RES-40)", () => {
    const stimulus = [{ label: "Text 1", textType: "prose", title: "The welcome desk", author: "Tenacity Original", source: "Tenacity Original", body: "A short text.\nIts second paragraph." }];
    const paper = { ...englishMarkingSamples["practice-paper"], stimulus };
    const build = async (resource) => extractZipEntry(await buildResourceDocx("practice-paper", resource, {
      studentName: "Mei Tanaka", subject: "english", year: 8, answerMode: "answers",
    }), "word/document.xml").toString("utf8");
    const paragraphs = (xml) => xml.match(/<w:p>.*?<\/w:p>|<w:p [^>]*>.*?<\/w:p>/gs) || [];
    const headingOf = (xml, text) => paragraphs(xml).find((p) => p.includes(`>${text}</w:t>`) && p.includes("<w:pBdr>"));

    it("breaks the page on the section heading itself, not in a paragraph before it", async () => {
      const xml = await build(paper);
      // A break in its own paragraph that did not fit at the foot of a full
      // page moved to the next one and left it blank.
      for (const heading of ["Stimulus booklet", "Section A", "Marking Guide"]) {
        assert.match(headingOf(xml, heading), /<w:pageBreakBefore\/>/, heading);
      }
      assert.doesNotMatch(xml, /<w:br w:type="page"\/>/);
    });

    it("lets a section follow the stimulus on the same page when the resource asks", async () => {
      const xml = await build({ ...paper, layout: { joinBefore: ["Section A"] } });
      assert.doesNotMatch(headingOf(xml, "Section A"), /<w:pageBreakBefore\/>/);
      assert.doesNotMatch(xml, /<w:br w:type="page"\/>/);
      // The other sections still start their pages.
      assert.match(headingOf(xml, "Stimulus booklet"), /<w:pageBreakBefore\/>/);
      assert.match(headingOf(xml, "Marking Guide"), /<w:pageBreakBefore\/>/);
    });

    it("never joins answers or a marking guide to the student's last question", async () => {
      const xml = await build({ ...paper, layout: { joinBefore: ["Marking Guide", "Stimulus booklet"] } });
      assert.match(headingOf(xml, "Marking Guide"), /<w:pageBreakBefore\/>/);
      assert.match(headingOf(xml, "Stimulus booklet"), /<w:pageBreakBefore\/>/);
    });

    it("builds every resource type without a page break paragraph before a heading", async () => {
      for (const [resourceType, sample] of Object.entries(samples)) {
        const xml = extractZipEntry(await buildResourceDocx(resourceType, sample, {
          studentName: "Mei Tanaka", subject: sample.subject, year: sample.year, answerMode: "answers",
        }), "word/document.xml").toString("utf8");
        const all = paragraphs(xml);
        all.forEach((p, index) => {
          if (!p.includes('<w:br w:type="page"/>')) return;
          assert.ok(!(all[index + 1] || "").includes("<w:pBdr>") || !(all[index + 1] || "").includes("<w:keepLines/>"),
            `${resourceType}: a page break paragraph sits before a heading`);
          // What is left (a cover page, say) is one point high, so it always fits.
          assert.match(p, /w:line="20" w:lineRule="exact"/, resourceType);
        });
      }
    });
  });

  for (const [resourceType, sample] of Object.entries(englishMarkingSamples)) {
    it(`builds an English ${resourceType} with model answers`, async () => {
      const buffer = await buildResourceDocx(resourceType, sample, {
        studentName: "Mei Tanaka",
        subject: "english",
        year: sample.year,
        answerMode: "worked",
      });
      const documentText = extractXmlText(buffer, "word/document.xml");

      assert.match(documentText, /Marking Guide/);
      assert.match(documentText, /Suggested Response/);
      assert.match(documentText, /Marking Criteria/);
    });

    it(`builds an English ${resourceType} marking guide with criteria only (RES-36)`, async () => {
      // A row may still carry a response (an older job, or a model that sent
      // one anyway); Marking guide mode must not print it.
      const buffer = await buildResourceDocx(resourceType, sample, {
        studentName: "Mei Tanaka",
        subject: "english",
        year: sample.year,
        answerMode: "answers",
      });
      const documentText = extractXmlText(buffer, "word/document.xml");

      assert.match(documentText, /Marking Guide/);
      assert.match(documentText, /Marking Criteria/);
      assert.doesNotMatch(documentText, /Suggested Response/);
      for (const row of sample.markingGuide || []) {
        if (row.suggestedResponse) assert.ok(!documentText.includes(row.suggestedResponse));
      }
    });

    it(`accepts an English ${resourceType} marking guide without responses`, async () => {
      const criteriaOnly = clone(sample);
      criteriaOnly.markingGuide = (criteriaOnly.markingGuide || []).map(({ suggestedResponse, ...row }) => row);
      await assert.doesNotReject(buildResourceDocx(resourceType, criteriaOnly, {
        subject: "english",
        year: sample.year,
        answerMode: "answers",
      }));
      await assert.rejects(
        buildResourceDocx(resourceType, criteriaOnly, { subject: "english", year: sample.year, answerMode: "worked" }),
        /suggestedResponse/
      );
    });
  }

  it("builds question resources without tutor answer sections", async () => {
    const cases = [
      ["practice-paper", "answers", /Mark Scheme/],
      ["topic-booklet", "answers", /Answers/],
      ["diagnostic-test", "answers", /Answer Key/],
      ["mixed-review", "answers", /Answers/],
      ["annotation-task", "markingGuide", /Answer Guide - Tutor Copy/],
    ];

    for (const [resourceType, tutorCopyField, forbidden] of cases) {
      const sample = clone(samples[resourceType]);
      delete sample[tutorCopyField];
      const buffer = await buildResourceDocx(resourceType, sample, {
        answerMode: "none",
        studentName: "Mei Tanaka",
        subject: sample.subject,
        year: sample.year,
      });
      const documentText = extractXmlText(buffer, "word/document.xml");

      assert.doesNotMatch(documentText, forbidden);
    }
  });

  it("uses practice-paper mark defaults and honours the tutor visibility choice", async () => {
    const marksTag = /\[\d+\s*marks?\]/;

    const practice = await buildResourceDocx("practice-paper", samples["practice-paper"], {
      studentName: "Mei Tanaka",
      subject: "maths",
      year: 8,
    });
    assert.match(extractXmlText(practice, "word/document.xml"), marksTag);

    const hiddenPractice = await buildResourceDocx("practice-paper", samples["practice-paper"], {
      studentName: "Mei Tanaka",
      subject: "maths",
      year: 8,
      showMarks: false,
    });
    assert.doesNotMatch(extractXmlText(hiddenPractice, "word/document.xml"), marksTag);

    // Other resource types stay hidden by default, but display marks when the
    // tutor enables the option.
    for (const resourceType of ["diagnostic-test", "mixed-review", "topic-booklet", "annotation-task"]) {
      const sample = samples[resourceType];
      const hidden = await buildResourceDocx(resourceType, sample, {
        studentName: "Mei Tanaka",
        subject: sample.subject,
        year: sample.year,
      });
      assert.doesNotMatch(
        extractXmlText(hidden, "word/document.xml"),
        marksTag,
        `${resourceType} should hide marks by default`
      );

      const shown = await buildResourceDocx(resourceType, sample, {
        studentName: "Mei Tanaka",
        subject: sample.subject,
        year: sample.year,
        showMarks: true,
      });
      assert.match(
        extractXmlText(shown, "word/document.xml"),
        marksTag,
        `${resourceType} should render marks when requested`
      );
    }
  });

  it("does not render legacy instruction sections in maths resources", async () => {
    const cases = [
      ["practice-paper", samples["practice-paper"], /Answer all questions|Show working|Instructions/],
      ["diagnostic-test", samples["diagnostic-test"], /Answer all questions/],
      ["topic-booklet", samples["topic-booklet"], /Complete independently/],
    ];

    for (const [resourceType, sample, forbidden] of cases) {
      const buffer = await buildResourceDocx(resourceType, sample, {
        studentName: "Mei Tanaka",
        subject: sample.subject,
        year: sample.year,
      });
      const documentText = extractXmlText(buffer, "word/document.xml");

      assert.doesNotMatch(documentText, forbidden);
    }
  });

  it("rejects unsupported diagram types before rendering", async () => {
    const sample = clone(samples["diagnostic-test"]);
    sample.questions[0].diagram = {
      type: "unsupported-diagram",
    };

    await assert.rejects(
      () => buildResourceDocx("diagnostic-test", sample),
      /unsupported-diagram is not supported/
    );
  });

  it("rejects malformed answer JSON before rendering", async () => {
    const sample = clone(samples["diagnostic-test"]);
    delete sample.answers;
    await assert.rejects(
      () => buildResourceDocx("diagnostic-test", sample),
      /Invalid resource JSON: diagnosticTest\.answers must be an array/
    );
  });

  it("rejects malformed sectioned resource JSON before rendering", async () => {
    const sample = clone(samples["practice-paper"]);
    delete sample.sections[0].questions;
    await assert.rejects(
      () => buildResourceDocx("practice-paper", sample),
      /Invalid resource JSON: practicePaper\.sections\[0\]\.questions must be an array/
    );
  });

  it("rejects malformed study guide JSON before rendering", async () => {
    const sample = clone(samples["study-guide"]);
    delete sample.sections[0].keyPoints;
    await assert.rejects(
      () => buildResourceDocx("study-guide", sample),
      /Invalid resource JSON: studyGuide\.sections\[0\]\.keyPoints must be an array/
    );
  });

  it("rejects malformed topic booklet JSON before rendering", async () => {
    const sample = clone(samples["topic-booklet"]);
    delete sample.endQuiz;
    await assert.rejects(
      () => buildResourceDocx("topic-booklet", sample),
      /Invalid resource JSON: topicBooklet\.endQuiz\.sections must contain at least 1 item/
    );
  });

  it("rejects malformed English resource JSON before rendering", async () => {
    const sample = clone(samples["annotation-task"]);
    delete sample.passageText;
    await assert.rejects(
      () => buildResourceDocx("annotation-task", sample),
      /Invalid resource JSON: annotationTask\.passageText must be a string/
    );
  });
});

describe("subject-aware content models", () => {
  it("renders an English topic booklet as model analysis, not a worked-example table", async () => {
    const buffer = await buildResourceDocx("topic-booklet", englishMarkingSamples["topic-booklet"], {
      studentName: "Mei Tanaka",
      subject: "english",
      year: 8,
    });
    const text = extractXmlText(buffer, "word/document.xml");

    for (const needle of ["Model Analysis", "Quote", "Technique", "Analysis", "Why wait?", "Model Paragraph"]) {
      assert.ok(text.includes(needle), `English booklet missing: ${needle}`);
    }
    assert.doesNotMatch(text, /Worked Examples/, "English booklet must not render a maths worked-example section");
    assert.ok(text.includes("Key Terms"), "English booklet relabels definitions");
  });

  it("renders an English study guide with quotations and context, not formulas", async () => {
    const sample = {
      title: "Macbeth Study Guide",
      subject: "english",
      year: 10,
      topics: ["Macbeth", "theme"],
      sections: [
        {
          title: "Ambition",
          summary: "Ambition drives Macbeth's downfall.",
          keyPoints: ["Unchecked ambition corrupts."],
          definitions: [{ term: "Soliloquy", definition: "A speech revealing inner thought." }],
          quotations: [{ quote: "Vaulting ambition", significance: "Names the flaw that destroys him." }],
          contextNotes: ["Written for a Jacobean audience under King James I."],
        },
      ],
      quickReference: [{ concept: "Hamartia", summary: "The tragic flaw." }],
    };

    const buffer = await buildResourceDocx("study-guide", sample, {
      studentName: "Mikaela Abboud",
      subject: "english",
      year: 10,
    });
    const text = extractXmlText(buffer, "word/document.xml");

    for (const needle of ["Key Quotations", "Significance", "Vaulting ambition", "Context", "Key Terms"]) {
      assert.ok(text.includes(needle), `English study guide missing: ${needle}`);
    }
    assert.doesNotMatch(text, /Formulas/, "English study guide must not render a Formulas section");
  });

  it("still renders maths study-guide formulas", async () => {
    const buffer = await buildResourceDocx("study-guide", samples["study-guide"], {
      studentName: "Mei Tanaka",
      subject: "maths",
      year: 8,
    });
    const text = extractXmlText(buffer, "word/document.xml");
    assert.ok(text.includes("Formulas"), "maths study guide still renders formulas");
  });
});

describe("custom resource block rendering", () => {
  const sample = {
    title: "Custom Block Coverage",
    subject: "english",
    year: 10,
    resourceType: "custom",
    topic: "Macbeth",
    blocks: [
      { type: "heading", text: "About the play" },
      { type: "paragraph", text: "Macbeth is a tragedy." },
      { type: "table", headers: ["Character", "Role"], rows: [["Macbeth", "Thane of Glamis"]] },
      { type: "bulletList", items: ["Blood symbolises guilt.", "Sleep symbolises innocence."] },
      { type: "noteBox", title: "A note on the witches", text: "They never force Macbeth to act." },
    ],
  };

  it("dispatches each block by type instead of flattening into one table", async () => {
    const buffer = await buildResourceDocx("custom", sample, {
      studentName: "Mikaela Abboud",
      subject: "english",
      year: 10,
    });
    const text = extractXmlText(buffer, "word/document.xml");
    const xml = extractZipEntry(buffer, "word/document.xml").toString("utf8");

    // Every authored block keeps its content.
    for (const needle of [
      "About the play",
      "Macbeth is a tragedy.",
      "Character",
      "Thane of Glamis",
      "A note on the witches",
    ]) {
      assert.ok(text.includes(needle), `missing content: ${needle}`);
    }

    // bulletList renders as real bullets, not a comma-joined table cell.
    assert.ok(text.includes("•"), "bulletList did not render as bullets");
    assert.match(text, /Blood symbolises guilt\./);

    // Regression guard: if the blocks array is wrongly tabularised, objectTable leaks the block
    // field names ("Headers", "Rows", "Items") and type values ("bulletList", "noteBox") onto the
    // page. None of these schema artefacts should ever reach the rendered document.
    assert.doesNotMatch(text, /\b(Headers|Rows|Items|Bulletlist|Notebox)\b/i);

    // The data table is one of several tables (heading bar, data table, note box), proving the
    // document was not flattened into a single mega-table holding every block as a row.
    const tableCount = (xml.match(/<w:tbl>/g) || []).length;
    assert.ok(tableCount >= 2, `expected multiple distinct tables, got ${tableCount}`);
  });
});

describe("English practice paper stimulus booklet", () => {
  const stimulusSample = {
    title: "Growing Up Practice Paper",
    subject: "english",
    year: 10,
    focus: "Growing up",
    totalMarks: 4,
    timeAllowed: "45 minutes",
    stimulus: [
      {
        label: "Text 1",
        textType: "poem",
        title: "Childhood's End",
        author: "A Real Poet",
        source: "Wikisource — Childhood's End (https://en.wikisource.org/wiki/x)",
        body: "I used to know your laugh\nbefore it changed\n\nYou are taller now",
      },
      {
        label: "Text 2",
        textType: "prose",
        title: "The Audition",
        author: "Another Author",
        source: "Project Gutenberg (https://gutenberg.org/y)",
        body: "Declan had practised the monologue forty-seven times.",
      },
    ],
    sections: [
      {
        title: "Section I",
        questions: [{ number: 1, stem: "Analyse how Text 1 explores change.", marks: 4, workingLines: 4, parts: null }],
      },
    ],
    markingGuide: [{ questionNumber: 1, suggestedResponse: "Discusses change.", markingCriteria: ["Refers to the text."], marks: 4 }],
  };

  it("renders each stimulus text and preserves poem line/stanza breaks", async () => {
    const buffer = await buildResourceDocx("practice-paper", clone(stimulusSample), {
      subject: "english",
      year: 10,
      answerMode: "none",
    });
    const xml = extractZipEntry(buffer, "word/document.xml").toString("utf8");
    const text = xml.replace(/<[^>]+>/g, "");

    // (extractXmlText strips tags but not entities, so an apostrophe in a title
    // stays as &apos; — match on entity-free substrings.)
    assert.match(text, /Stimulus booklet/);
    assert.match(text, /Childhood/);
    assert.match(text, /The Audition/);

    // The two poem lines must land in separate paragraphs, not one run-on block:
    // a paragraph boundary must appear between them in the raw XML.
    const first = xml.indexOf("I used to know your laugh");
    const second = xml.indexOf("before it changed");
    assert.ok(first > -1 && second > first, "poem lines missing or out of order");
    assert.match(xml.slice(first, second), /<\/w:p>/);
  });

  it("omits the stimulus booklet for maths papers", async () => {
    const buffer = await buildResourceDocx("practice-paper", clone(samples["practice-paper"]), {
      subject: "maths",
      year: 8,
      answerMode: "none",
    });
    const text = extractXmlText(buffer, "word/document.xml");
    assert.doesNotMatch(text, /Stimulus booklet/);
  });
});

describe("stimulus booklet renders across all English resource types", () => {
  const stimulusFixture = [
    {
      label: "Text 1",
      textType: "poem",
      title: "A Sourced Poem",
      author: "Real Poet",
      source: "Wikisource (https://en.wikisource.org/wiki/x)",
      body: "line one\nline two\n\nline three",
    },
  ];

  const englishSamples = {
    worksheet: {
      title: "Reading Worksheet", subject: "english", year: 10, topic: "Growing up", totalMarks: 4,
      stimulus: stimulusFixture,
      questions: [{ number: 1, stem: "Analyse Text 1.", marks: 4, workingLines: 4, parts: null }],
    },
    "diagnostic-test": { ...englishMarkingSamples["diagnostic-test"], stimulus: stimulusFixture },
    "mixed-review": { ...englishMarkingSamples["mixed-review"], stimulus: stimulusFixture },
    "topic-booklet": { ...englishMarkingSamples["topic-booklet"], stimulus: stimulusFixture },
    "study-guide": {
      title: "Growing Up Study Guide", subject: "english", year: 10, topics: ["Growing up"],
      stimulus: stimulusFixture,
      sections: [{ title: "Themes", summary: "Coming of age.", keyPoints: ["Identity shifts"] }],
    },
    "essay-scaffold": {
      title: "Growing Up Essay Scaffold", subject: "english", year: 10, topics: ["Growing up"],
      stimulus: stimulusFixture,
      essayType: "Analytical essay", essayQuestion: "How is growing up shown in Text 1?", targetWordCount: 600,
      sections: [{ name: "Introduction", purpose: "Set up the thesis.", suggestedWordCount: 80, prompts: ["What is your thesis?"], sentenceStarters: ["This essay argues"], planningLines: 2 }],
      generalGuidance: ["Support each point with evidence."],
    },
  };

  for (const [resourceType, sample] of Object.entries(englishSamples)) {
    it(`renders the stimulus booklet in a ${resourceType}`, async () => {
      const buffer = await buildResourceDocx(resourceType, clone(sample), {
        subject: "english",
        year: 10,
        answerMode: "none",
      });
      const xml = extractZipEntry(buffer, "word/document.xml").toString("utf8");
      const text = xml.replace(/<[^>]+>/g, "");
      assert.match(text, /Stimulus booklet/, `${resourceType} missing stimulus booklet`);
      assert.match(text, /A Sourced Poem/, `${resourceType} missing stimulus title`);
      // Poem lines stay in separate paragraphs (not one run-on block).
      const first = xml.indexOf("line one");
      const second = xml.indexOf("line two");
      assert.ok(first > -1 && second > first, `${resourceType} poem lines missing/out of order`);
      assert.match(xml.slice(first, second), /<\/w:p>/, `${resourceType} poem lines not split into paragraphs`);
    });
  }

  it("omits the stimulus booklet for a maths resource even if stimulus data is present", async () => {
    const buffer = await buildResourceDocx("worksheet", {
      title: "Maths Worksheet", subject: "maths", year: 8, topic: "Equations", totalMarks: 2,
      stimulus: stimulusFixture,
      questions: [{ number: 1, stem: "Solve x + 1 = 2.", marks: 2, workingLines: 2, parts: null }],
    }, { subject: "maths", year: 8, answerMode: "none" });
    const text = extractXmlText(buffer, "word/document.xml");
    assert.doesNotMatch(text, /Stimulus booklet/);
  });

  it("renders verified excerpts and front-text references inside topic sections", async () => {
    const sample = clone(englishMarkingSamples["topic-booklet"]);
    sample.stimulus = stimulusFixture;
    sample.subTopics[0].stimulus = [{
      ...stimulusFixture[0],
      title: "Lines 2–3 from A Sourced Poem",
      body: "line two\n\nline three",
    }];
    sample.subTopics[0].sourceReferences = [{
      label: "Text 1",
      title: "A Sourced Poem",
    }];
    const buffer = await buildResourceDocx("topic-booklet", sample, {
      subject: "english",
      year: 8,
      answerMode: "answers",
    });
    const text = extractXmlText(buffer, "word/document.xml");
    assert.match(text, /Source Material/);
    assert.match(text, /Lines 2-3 from A Sourced Poem/);
    assert.match(text, /Refer to Text 1 \(A Sourced Poem\) in the Stimulus booklet/);
  });
});

describe("topic booklet quiz answers (RES-153)", () => {
  it("files quiz answers under their own heading when a quiz section shares a sub-topic's name", async () => {
    const sample = clone(samples["topic-booklet"]);
    // As in the 10 Dec 2026 benchmark (m08): the quiz section is named after the sub-topic it tests.
    sample.endQuiz.sections[0].title = "One-step equations";
    sample.endQuiz.sections[0].questions[0].number = 1;
    sample.answers.endQuizAnswers = [{ section: "One-step equations", questionNumber: 1, partLabel: null, answer: "x = 7" }];
    const buffer = await buildResourceDocx("topic-booklet", sample, { studentName: "Mei Tanaka", subject: "maths", year: 8, answerMode: "answers" });
    const text = extractXmlText(buffer, "word/document.xml");
    const answers = text.slice(text.lastIndexOf("Answers"));
    assert.match(answers, /One-step equations[\s\S]*x = 5[\s\S]*End of Topic Quiz: One-step equations[\s\S]*x = 7/);
  });

  it("keeps a quiz section's own name when it already says it is a quiz", async () => {
    const buffer = await buildResourceDocx("topic-booklet", samples["topic-booklet"], { studentName: "Mei Tanaka", subject: "maths", year: 8, answerMode: "answers" });
    const text = extractXmlText(buffer, "word/document.xml");
    assert.doesNotMatch(text, /End of Topic Quiz: Quiz/);
  });
});

describe("cover and comparison polish (RES-155)", () => {
  it("names the subject with a capital on a booklet and a paper cover", async () => {
    for (const type of ["topic-booklet", "practice-paper"]) {
      const sample = samples[type];
      const text = extractXmlText(await buildResourceDocx(type, sample, { studentName: "Mei Tanaka", subject: "maths", year: 8 }), "word/document.xml");
      assert.match(text, /Year 8 Maths/, type);
      assert.doesNotMatch(text, /Year 8 maths/, type);
    }
  });

  it("prints a comparison typed between words as its sign, and leaves a source text as typed", () => {
    const { cleanText } = require("../../src/resources/builder/shared");
    assert.equal(cleanText("Check that minimum <= Q1 <= median and Q3 >= median."), "Check that minimum ≤ Q1 ≤ median and Q3 ≥ median.");
    assert.equal(cleanText("A <=> B"), "A <=> B");
    assert.equal(cleanText("if a <= b", { verbatim: true }), "if a <= b");
  });
});
