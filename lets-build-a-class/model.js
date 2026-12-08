/* Let's Build a Class: game rules and all game copy. No DOM.
   Browser: classic script, exposes window.Model. Node: module.exports (for tests). */
(function (root) {
  'use strict';

  const BUDGET = 15;            // TA minutes per student per week
  const COST = { oral: 12, quiz: 1, grade: 6 }; // TA minutes per student, per pset
  const STEPS = ['freq', 'weight', 'check', 'detail', 'home', 'grader', 'recit'];

  const fmt = n => String(Math.round(n * 10) / 10);

  /* Everything computable from a (possibly partial) answers object.
     answers: { freq:'weekly'|'biweekly', weight:0|3|5|10|15|20|25,
                check:'none'|'oral'|'written'   (one kind of check-in at most),
                detail: oral -> 'half'|'every', written -> 'oh'|'rec', none -> 'none',
                home:number, grader:'none'|'ta'|'assist'|'ai', recit:'required'|'optional'|'optin' } */
  function derive(a) {
    const f = a.freq === 'biweekly' ? 0.5 : 1;
    const hasOral = a.check === 'oral', hasQuiz = a.check === 'written';
    const oralMode = hasOral && a.detail ? a.detail : null;   // 'half' | 'every'
    const venue = hasQuiz && a.detail ? a.detail : null;      // 'oh' | 'rec'
    const oral = oralMode === 'every' ? COST.oral * f : oralMode === 'half' ? COST.oral * f / 2 : 0;
    const quiz = venue === 'oh' ? COST.quiz * f : 0;   // in recitation it rides on time already staffed
    const grade = a.grader === 'ta' ? COST.grade * f : a.grader === 'assist' ? COST.grade * f / 2 : 0;
    const used = oral + quiz + grade;
    const T = a.weight == null ? null : a.weight;
    const checks = hasOral || hasQuiz;
    const home = a.home == null ? null : a.home;
    const checkW = home != null && checks ? T - home : 0;   // credit carried by the check-ins
    const exam = T == null ? null : 100 - T - (a.recit === 'required' ? 5 : 0);
    return {
      oral, quiz, grade, used,
      oh: Math.max(0, BUDGET - used), over: used > BUDGET,
      T, home, checkW, exam,
      hasOral, hasQuiz, checks, oralMode, venue
    };
  }

  /* The question for step `id`, given the answers so far.
     Returns { prompt, hint?, meter, options:[{ v, name?, desc?, big?, cost, chip? }] }.
     `big` marks a compact numeric tile (weight and home steps). `cost` is the TA minutes
     per student per week this option adds; `chip` is its label on meter steps.
     A question with a single option needs no asking: the UI answers it itself. */
  function question(id, a) {
    const d = derive(a), T = d.T;
    let prompt, hint, options, meter = false;
    switch (id) {
      case 'freq':
        prompt = 'How often are psets due?';
        options = [{ v: 'weekly', name: 'Every week' }, { v: 'biweekly', name: 'Every two weeks' }];
        break;
      case 'weight':
        prompt = 'How much of the grade is psets?';
        options = [0, 3, 5, 10, 15, 20, 25].map(x => ({ v: x, big: x + '%' }));
        break;
      case 'check':
        prompt = 'What kind of check-in?';
        options = [
          { v: 'none', name: 'None' },
          { v: 'oral', name: 'Oral', desc: 'Explain it to a TA.' },
          { v: 'written', name: 'Written', desc: 'Quiz on a pset problem.' }
        ];
        break;
      case 'detail':
        meter = true;
        if (d.hasOral) {
          prompt = 'Oral check-ins on which psets?';
          options = [{ v: 'half', name: 'A random half' }, { v: 'every', name: 'Every pset' }];
        } else if (d.hasQuiz) {
          prompt = 'Where do written check-ins happen?';
          options = [{ v: 'oh', name: 'In office hours' }, { v: 'rec', name: 'In recitation' }];
        } else {
          prompt = 'No check-ins.';
          options = [{ v: 'none', name: 'None' }];
        }
        break;
      case 'home':
        if (!d.checks) {
          prompt = 'No check-ins, so at-home writeups get all the credit.';
          options = [{ v: T, big: T + '%' }];
        } else {
          prompt = 'How much credit for at-home writeups?';
          options = [0, 5, 10, 15, 20, 25].filter(x => x <= T).map(x => ({ v: x, big: x + '%' }));
        }
        break;
      case 'grader':
        meter = true;
        prompt = 'Who grades the at-home writeups?';
        options = [{ v: 'none', name: 'Nobody' }, { v: 'ta', name: 'TAs' }, { v: 'assist', name: 'Claude-assisted TAs' }, { v: 'ai', name: 'Claude only' }];
        break;
      case 'recit':
        prompt = 'Is recitation required?';
        options = [
          { v: 'required', name: 'Required' },
          { v: 'optional', name: 'Optional' },
          { v: 'optin', name: 'Students choose in week 4', desc: 'Attendance points or exam points.' }
        ];
        break;
      default:
        throw new Error('unknown step ' + id);
    }
    options = options.map(o => {
      const cost = derive(Object.assign({}, a, { [id]: o.v })).used - d.used;
      const out = Object.assign({}, o, { cost });
      if (meter) out.chip = cost > 0 ? '+' + fmt(cost) + ' min' : '0 min';
      return out;
    });
    const q = { prompt, meter, options };
    if (hint) q.hint = hint;
    return q;
  }

  /* Instant-loss check, run right after answering step `id`. Returns null or a loss kind,
     which is also the name of its scene: 'nopsets' | 'claude' | 'taquit'. */
  function checkLoss(a, id) {
    if (id === 'weight' && a.weight < 5) return 'nopsets';
    if (id === 'home' && a.home >= 10) return 'claude';
    if (derive(a).over) return 'taquit';
    return null;
  }

  /* The one line a loss screen shows. */
  function lossTitle(kind) {
    return { nopsets: 'NOBODY DID THE PSETS', claude: 'CLAUDE DID THE PSETS', taquit: 'THE TAs QUIT' }[kind];
  }

  /* Syllabus rows: [{ id, ids?, label, value }] in step order; value is null until answered.
     `ids` lists the steps a row covers when it covers more than its own. */
  function padLines(a) {
    const d = derive(a);
    let grade = null;
    if (a.weight != null) {
      grade = 'Psets ' + d.T + '%';
      if (a.recit === 'required') grade += ' · Recitation 5% · Exams ' + d.exam + '%';
      else if (a.recit === 'optin') grade += ' · Exams ' + (d.exam - 5) + '-' + d.exam + '%';
      else grade += ' · Exams ' + d.exam + '%';
    }
    let check = null;
    if (a.check) {
      check = { none: 'None', oral: 'Oral', written: 'Written' }[a.check];
      if (d.checks && a.detail) check += { half: ', random half', every: ', every pset', oh: ', in office hours', rec: ', in recitation' }[a.detail];
      if (d.checks && d.home != null) check += ' · ' + fmt(d.checkW) + '%';
    }
    return [
      { id: 'freq', label: 'Psets', value: a.freq ? (a.freq === 'weekly' ? 'Weekly' : 'Every 2 weeks') : null },
      { id: 'weight', label: 'Grade', value: grade },
      { id: 'check', ids: ['check', 'detail'], label: 'Check-ins', value: check },
      { id: 'home', label: 'At-home writeups', value: a.home != null ? a.home + '%' : null },
      { id: 'grader', label: 'Graded by', value: a.grader ? { none: 'Nobody', ta: 'TAs', assist: 'Claude-assisted TAs', ai: 'Claude only' }[a.grader] : null },
      { id: 'recit', label: 'Recitation', value: a.recit ? { required: 'Required', optional: 'Optional', optin: 'Student choice' }[a.recit] : null }
    ];
  }

  const clampPip = v => Math.max(0, Math.min(5, Math.round(v)));

  /* End-of-semester report for a complete, surviving answers object.
     Returns { good:[string], bad:[string], engage, morale (0-5 each), riot, d } where
     d = derive(a). Every syllabus has at least one entry in `bad`. */
  function report(a) {
    const d = derive(a), good = [], bad = [];
    const G = t => good.push(t), B = t => bad.push(t);
    const weekly = a.freq === 'weekly';
    const T = a.weight, H = a.home, C = T - H;
    const hasQuiz = d.hasQuiz, checks = d.checks, oralMode = d.oralMode, venue = d.venue;
    const live = checks && C > 0;       // check-ins carry credit
    const dead = checks && C === 0;     // check-ins exist but are worth nothing
    const riot = a.grader === 'assist' || a.grader === 'ai';
    const humanFb = a.grader === 'ta' || a.grader === 'assist';
    const ownHomeFb = H === 0 && humanFb;   // feedback landed on students' own at-home writing

    // pset frequency
    if (weekly) { G('Steady weekly practice'); B('Deadline fatigue'); }
    else { G(d.used > 0 ? 'Lighter TA load' : 'Fewer deadlines'); B('Night-before psets'); }

    // check-ins
    if (live && oralMode === 'every') { G('Nobody can fake an oral check-in'); B('Check-in nerves'); }
    if (live && oralMode === 'half') { G('Random check-ins keep most honest'); B('Students gamble on no check-in'); }
    if (dead) B('Students skip 0% check-ins');
    if (!checks) B('Nobody checks anything');
    const quizDraws = venue === 'rec' && live;   // the quiz is why students come to recitation
    if (hasQuiz && live) {
      G('Readable exam writing');
      B('Students memorize Claude\'s solutions');
      if (venue === 'rec') {
        if (a.recit !== 'required') G('The quiz fills recitation');
        B('Less teaching in recitation');
      }
    }

    // at-home writeups and who grades them
    if (H > 0) {
      B('Claude writes the writeups');
      if (a.grader === 'ta') B('TAs grade Claude');
      if (a.grader === 'assist') B('Claude helps TAs grade Claude');
      if (a.grader === 'ai') { G('Grading takes no TA time'); B('Claude grades Claude'); }
    } else {
      if (a.grader === 'none') B('Nobody writes anything at home');
      if (humanFb) { G('Honest writeups get real feedback'); B('Only keen students submit'); }
      if (a.grader === 'ai') { G('Grading takes no TA time'); B('Claude\'s feedback goes unread'); }
    }
    if (riot) B('Students riot over Claude grading');

    // writing on the exams (written check-ins that count are covered above)
    if (hasQuiz && dead) B('Uneven exam writing');
    else if (!hasQuiz && ownHomeFb) B('Most still write poor exams');
    else if (!hasQuiz) B(H > 0 && a.grader !== 'none' ? 'No feedback on student writing since Claude did the writeups, so poor exam writing'
      : a.grader === 'ai' ? 'Claude\'s feedback ignored, so poor exam writing'
      : 'No feedback on writing, so poor exam writing');

    // office hours: whatever TA time is left
    if (d.oh === 0) B('No office hours');
    else if (d.oh <= 3) B('Barely any office hours');
    else if (d.oh < 9) G('Office hours survive');
    else G('Plenty of office hours');

    // recitation
    if (a.recit === 'required') { G('Full recitations'); B('Attendance by coercion'); }
    else if (a.recit === 'optional') B(quizDraws ? 'Students leave after the quiz' : 'Empty recitations');
    else {
      G('Half choose recitation and show up');
      B(quizDraws ? 'Opt-outs leave after the quiz' : 'Those who need recitation skip it');
    }

    // how the lecture hall looks at the end (0-5 each), for the closing scene
    let engage = a.recit === 'required' ? 3 : a.recit === 'optin' ? 2 : 0;
    if (quizDraws) engage = Math.max(engage + 1, 2.5);
    if (live) engage += oralMode === 'every' ? 1.5 : oralMode === 'half' ? 1 : 0;
    if (d.oh >= 6) engage += 0.5;

    let morale = 4;
    if (weekly) morale -= 1;
    if (riot) morale -= 3;
    if (a.recit === 'required') morale -= 1;
    if (d.oh === 0) morale -= 1; else if (d.oh <= 3) morale -= 0.5;
    if (live && oralMode === 'every') morale -= 0.5;
    if (d.oh >= 9) morale += 0.5;

    return { good, bad, engage: clampPip(engage), morale: clampPip(morale), riot, d };
  }

  /* Costs that are plain the moment a choice is made: shown as an alert right after
     answering step `id`. Each one is, or begins, a line of the report's `bad` list. */
  function alerts(a, id) {
    const d = derive(a), H = a.home, out = [];
    if (id === 'check' && a.check === 'none') out.push('Nobody checks anything');
    if (id === 'home') {
      if (H > 0) out.push('Claude writes the writeups');
      if (d.checks && d.checkW === 0) out.push('Students skip 0% check-ins');
    }
    if (id === 'grader') {
      if (a.grader === 'none' && !d.hasQuiz) out.push('No feedback on writing');
      if (H > 0 && a.grader === 'ta') out.push('TAs grade Claude');
      if (H > 0 && a.grader === 'assist') out.push('Claude helps TAs grade Claude');
      if (H > 0 && a.grader === 'ai') out.push('Claude grades Claude');
      if (a.grader === 'assist' || a.grader === 'ai') out.push('Students riot over Claude grading');
      if (d.oh === 0) out.push('No office hours');
    }
    return out;
  }

  const Model = {
    BUDGET, STEPS,
    fmt, derive, question, checkLoss, lossTitle, padLines, report, alerts
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Model;
  else root.Model = Model;
})(typeof window !== 'undefined' ? window : globalThis);
