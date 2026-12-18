/* NurseLyt smart search. Local and offline: no service, no API key. Exposes window.NurseSearch. */
(function (global) {
  "use strict";

  // Related terms broaden search without defining clinical equivalence.
  var GROUPS = [
    ["tuberculosis", "tb", "pulmonary tuberculosis"],
    ["diabetic ketoacidosis", "dka", "ketoacidosis"],
    ["hyperosmolar hyperglycemic state", "hhns", "hhs"],
    [
      "hypertension",
      "htn",
      "high blood pressure",
      "elevated blood pressure",
      "high bp",
    ],
    [
      "myocardial infarction",
      "mi",
      "heart attack",
      "stemi",
      "nstemi",
      "acute coronary syndrome",
    ],
    ["heart failure", "chf", "congestive heart failure", "cardiac failure"],
    ["cerebrovascular accident", "cva", "stroke", "brain attack"],
    [
      "chronic kidney disease",
      "ckd",
      "kidney disease",
      "end stage renal disease",
      "esrd",
    ],
    [
      "acute kidney injury",
      "aki",
      "acute renal failure",
      "kidney failure",
      "renal failure",
    ],
    ["diabetes mellitus", "dm", "diabetes", "sugar disease"],
    ["hypoglycemia", "low blood sugar", "low blood glucose"],
    ["hyperglycemia", "high blood sugar", "high blood glucose"],
    ["blood sugar", "glucose", "glycemic control"],
    ["insulin", "insulin therapy", "oral hypoglycemics", "hypoglycemic agents"],
    [
      "prenatal care",
      "pregnancy",
      "prenatal",
      "antepartum",
      "gestation",
      "maternal health",
      "stages of pregnancy",
    ],
    ["labor and delivery", "labor", "childbirth", "intrapartum", "delivery"],
    ["postpartum hemorrhage", "pph", "postpartum", "puerperium"],
    [
      "preeclampsia",
      "pre eclampsia",
      "pregnancy induced hypertension",
      "pih",
      "eclampsia",
    ],
    [
      "gastroesophageal reflux disease",
      "gerd",
      "reflux",
      "heartburn",
      "acid reflux",
    ],
    [
      "peptic ulcer disease",
      "peptic ulcer",
      "pud",
      "stomach ulcer",
      "gastric ulcer",
      "duodenal ulcer",
      "ulcer",
    ],
    ["urinary tract infection", "uti", "bladder infection", "cystitis"],
    ["hiv aids", "hiv", "aids", "human immunodeficiency virus"],
    ["sepsis", "septicemia", "septic shock", "blood infection"],
    ["seizure", "epilepsy", "convulsion", "status epilepticus"],
    [
      "anemia",
      "iron deficiency anemia",
      "megaloblastic anemia",
      "low hemoglobin",
    ],
    [
      "chronic obstructive pulmonary disease",
      "copd",
      "emphysema",
      "chronic bronchitis",
    ],
    ["asthma", "bronchial asthma", "wheezing"],
    ["pneumonia", "lung infection"],
    ["deep vein thrombosis", "dvt", "blood clot", "thrombophlebitis"],
    ["pulmonary embolism", "embolism", "lung clot"],
    ["acute respiratory distress syndrome", "ards", "respiratory distress"],
    [
      "hyperthyroidism",
      "graves disease",
      "thyroid storm",
      "overactive thyroid",
    ],
    ["hypothyroidism", "myxedema", "underactive thyroid"],
    ["hyponatremia", "low sodium"],
    ["hypernatremia", "high sodium"],
    ["hypokalemia", "low potassium"],
    ["hyperkalemia", "high potassium"],
    ["cancer", "carcinoma", "neoplasm", "oncology", "malignancy", "tumor"],
    ["anticoagulant", "blood thinner", "heparin", "warfarin"],
    ["shock", "hypovolemic shock", "cardiogenic shock"],
    ["burn injury", "burns", "burn"],
    ["head injury", "traumatic brain injury", "tbi", "brain injury"],
    ["nephrolithiasis", "kidney stone", "urolithiasis", "renal calculi"],
    ["rheumatoid arthritis", "ra", "arthritis"],
    ["osteoarthritis", "oa", "degenerative joint disease"],
    ["hepatitis", "liver inflammation"],
    ["liver cirrhosis", "cirrhosis", "liver failure"],
    [
      "syndrome of inappropriate antidiuretic hormone",
      "siadh",
      "inappropriate adh",
    ],
    ["systemic lupus erythematosus", "sle", "lupus"],
    ["parkinson disease", "parkinsons", "parkinsonism"],
    ["multiple sclerosis", "ms"],
    [
      "cholecystitis",
      "gallbladder inflammation",
      "gallstones",
      "cholelithiasis",
    ],
    ["appendicitis", "appendix"],
    ["pancreatitis", "pancreas inflammation"],
  ];

  // Words that carry no meaning in a search.
  var STOP = {
    a: 1,
    an: 1,
    and: 1,
    are: 1,
    at: 1,
    by: 1,
    for: 1,
    how: 1,
    in: 1,
    is: 1,
    of: 1,
    on: 1,
    or: 1,
    the: 1,
    to: 1,
    what: 1,
    when: 1,
    why: 1,
    with: 1,
    vs: 1,
  };
  // Relative weight of each study-note field. A title match counts most.
  var WEIGHTS = { title: 4, section: 1.5, definition: 2, bullets: 1 };

  function norm(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/\b(?:[a-z]\.)+[a-z]\.?(?=\s|$)/g, (a) => a.replaceAll(".", ""))
      .replace(/&/g, " and ")
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function stem(w) {
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + "y";
    if (w.length > 4 && /[^su]s$/.test(w)) return w.slice(0, -1);
    return w;
  }

  function stemText(s) {
    return norm(s)
      .split(" ")
      .filter(function (w) {
        return w && !STOP[w];
      })
      .map(stem)
      .join(" ");
  }

  var COMPILED = GROUPS.map(function (g) {
    return g.map(stemText).filter(Boolean);
  });

  function nearestWord(token, vocabulary) {
    const max = token.length >= 7 ? 2 : 1;
    let distance = max + 1;
    let nearest = null;
    // Reuse two rows across all candidates. Keep the first hit on distance ties.
    let previous = new Array(token.length + 1);
    let current = new Array(token.length + 1);
    for (const word of vocabulary) {
      if (Math.abs(word.length - token.length) >= distance) continue;
      for (let j = 0; j <= token.length; j++) previous[j] = j;
      let minimum = 0;
      for (let i = 1; i <= word.length; i++) {
        current[0] = i;
        minimum = i;
        for (let j = 1; j <= token.length; j++) {
          current[j] = Math.min(
            previous[j] + 1,
            current[j - 1] + 1,
            previous[j - 1] + (word[i - 1] === token[j - 1] ? 0 : 1),
          );
          if (current[j] < minimum) minimum = current[j];
        }
        const spare = previous;
        previous = current;
        current = spare;
        if (minimum >= distance) break;
      }
      if (minimum < distance && previous[token.length] < distance) {
        nearest = word;
        distance = previous[token.length];
        if (distance === 1) break;
      }
    }
    return nearest;
  }

  let cache = null;
  function indexFor(notes) {
    if (cache?.source !== notes)
      cache = { source: notes, docs: [], vocab: new Set(), ranks: new Map() };
    return cache;
  }

  function addNotes(index, count) {
    const limit = Math.min(index.source.length, index.docs.length + count);
    while (index.docs.length < limit) {
      const n = index.source[index.docs.length];
      const doc = {
        title: stemText(n.topic),
        section: stemText(n.section),
        definition: stemText(n.definition),
        bullets: stemText((n.bullets || []).join(" ")),
      };
      for (const field of Object.keys(doc)) {
        for (const word of doc[field].split(" "))
          if (word) index.vocab.add(word);
        doc[field] = " " + doc[field] + " ";
      }
      index.docs.push(doc);
    }
  }
  // Let the library paint first. Build the offline index in short batches between frames.
  function prepare(notes) {
    const index = indexFor(notes);
    if (index.pending || index.docs.length === notes.length) return;
    index.pending = true;
    const step = () => {
      if (index !== cache || !index.pending) return;
      addNotes(index, 32);
      if (index.docs.length < notes.length) setTimeout(step, 8);
      else index.pending = false;
    };
    setTimeout(step, 0);
  }

  function buildIndex(notes) {
    const index = indexFor(notes);
    addNotes(index, notes.length);
    index.pending = false;
    return index;
  }

  function alternative(text, weight = 1) {
    const exact = " " + text + " ";
    const prefix = !text.includes(" ") && text.length >= 4;
    return { exact, needle: prefix ? " " + text : exact, weight };
  }

  function plan(query, index) {
    let rest = " " + query + " ";
    const concepts = [];
    COMPILED.forEach(function (group) {
      var hit = group.some(function (p) {
        return rest.indexOf(" " + p + " ") >= 0;
      });
      if (!hit) return;
      concepts.push(group.map((phrase) => alternative(phrase)));
      group.forEach(function (p) {
        rest = rest.split(" " + p + " ").join(" ");
      });
    });
    rest
      .trim()
      .split(" ")
      .filter(Boolean)
      .forEach(function (tok) {
        const alts = [alternative(tok)];
        if (tok.length >= 4 && tok.length <= 32 && !index.vocab.has(tok)) {
          const best = nearestWord(tok, index.vocab);
          if (best) alts.push(alternative(best, 0.9));
        }
        concepts.push(alts);
      });
    return concepts;
  }

  // Returns note indexes ordered by relevance. Empty query returns an empty list.
  function rank(query, notes) {
    const key = norm(query).slice(0, 100);
    if (!key) return [];
    const index = indexFor(notes);
    if (index.ranks.has(key)) return index.ranks.get(key).slice();
    buildIndex(notes);
    const stemmed = stemText(key);
    const concepts = plan(stemmed, index);
    const full = " " + stemmed + " ";
    const out = [];
    index.docs.forEach((doc, i) => {
      let total = 0;
      let covered = 0;
      for (const alternatives of concepts) {
        let best = 0;
        for (const { exact, needle, weight } of alternatives) {
          let score = doc.title === exact ? 8 : 0;
          if (doc.title.includes(needle)) score += WEIGHTS.title;
          if (doc.section.includes(needle)) score += WEIGHTS.section;
          if (doc.definition.includes(needle)) score += WEIGHTS.definition;
          if (doc.bullets.includes(needle)) score += WEIGHTS.bullets;
          if (score * weight > best) best = score * weight;
        }
        if (best > 0) {
          total += best;
          covered++;
        }
      }
      if (!covered) return;
      total += covered * 2;
      if (doc.title === full) total += 20;
      else if (doc.title.includes(full)) total += 6;
      out.push({ i, score: total });
    });
    out.sort((a, b) => b.score - a.score || a.i - b.i);
    const ranked = out.map((r) => r.i);
    if (index.ranks.size >= 24)
      index.ranks.delete(index.ranks.keys().next().value);
    index.ranks.set(key, ranked);
    return ranked.slice();
  }

  // Canonical names of the medical concepts a query was understood as, for "Showing results for".
  function concepts(query) {
    var q = " " + stemText(query) + " ";
    return GROUPS.filter(function (g, gi) {
      return COMPILED[gi].some(function (p) {
        return q.indexOf(" " + p + " ") >= 0;
      });
    }).map(function (g) {
      return g[0];
    });
  }

  global.NurseSearch = {
    prepare,
    rank: rank,
    concepts: concepts,
    normalize: norm,
  };
})(typeof window !== "undefined" ? window : globalThis);
