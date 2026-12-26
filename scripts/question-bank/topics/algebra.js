const { range, decimal, createQuestionFactory } = require('../shared');

const topic = {
  id: 'algebra',
  title: 'Algebraic Equations and Structure',
  sourceRefs: ['src_mastery_blueprint', 'src_tasks_bank', 'src_error_map', 'src_algebra_masterclass', 'src_kmethod_masterclass', 'src_quadratics_exam', 'src_mayjune_2024_p1']
};

function buildFactorQuestion(makeQuestion, index) {
  const rootPairs = [
    [3, 7], [4, 9], [-2, 5], [-6, -1], [8, -3], [10, 2], [-4, -5], [12, 1], [6, -7], [11, -2],
    [13, 4], [-8, 3], [9, 5], [-9, -4], [14, 2], [15, -1], [16, 3], [-10, 6], [7, 8], [5, -12],
    [18, 1], [-11, 2], [4, -13], [6, 9], [-7, -8]
  ];
  const [r1, r2] = rootPairs[index];
  const sum = r1 + r2;
  const product = r1 * r2;
  return makeQuestion(index, {
    subskill: 'Factorisable quadratic',
    difficulty: index < 10 ? 'foundation' : 'baseline',
    marks: 4,
    calculatorAllowed: false,
    prompt: `Solve: x^2 ${sum >= 0 ? '-' : '+'} ${Math.abs(sum)}x ${product >= 0 ? '+' : '-'} ${Math.abs(product)} = 0`,
    context: 'This is a clean factor-and-solve item. The examiner wants to see whether you recognise a product-sum structure before reaching for the formula.',
    learningIntent: 'Build automatic recognition of factor pairs so algebra becomes a quick mark-bank, not a panic zone.',
    decoder: 'Look at the constant and the middle coefficient together. You are searching for two numbers whose product gives the constant and whose total gives the middle term with sign.',
    whyThisPath: 'Factorising is the fastest valid route here because the quadratic opens with coefficient one and the factor pair lands exactly on the middle term.',
    examinerFocus: 'Correct factors, two linear equations, and both roots stated clearly.',
    methodPath: [
      'Read the sign of the middle term before choosing factor signs.',
      'Find the two numbers that multiply to the constant and add to the middle coefficient.',
      'Write the bracket pair and set each bracket equal to zero.',
      'State both roots and do a quick substitution check.'
    ],
    successChecks: ['Both roots multiply to the constant.', 'The two roots add to the negative of the coefficient of x.', 'Each root satisfies the original equation.'],
    patternKeys: ['kmethod_middle_term'],
    taskIds: ['task_kmethod'],
    expectedOutcome: { kind: 'roots', value: [r1, r2].sort((a, b) => a - b).join(', ') }
  });
}

function buildKMethodQuestion(makeQuestion, index, offset) {
  const data = [
    [2, 3, 5], [3, 2, -5], [4, -2, 3], [5, 1, -4], [2, -3, -4], [3, 4, 1], [4, 5, -2], [5, -3, 2], [2, 6, -1], [3, -4, -2],
    [4, 3, 4], [5, 2, 5], [2, -5, 3], [3, 6, -1], [4, -4, 5], [5, 3, -3], [2, 7, -2], [3, -2, 6], [4, 1, -7], [5, -1, 4]
  ];
  const [a, r1, r2] = data[index];
  const b = -a * (r1 + r2);
  const c = a * r1 * r2;
  return makeQuestion(offset + index, {
    subskill: 'Quadratic with leading coefficient greater than one',
    difficulty: 'baseline',
    marks: 5,
    calculatorAllowed: false,
    prompt: `Solve: ${a}x^2 ${b >= 0 ? '+' : '-'} ${Math.abs(b)}x ${c >= 0 ? '+' : '-'} ${Math.abs(c)} = 0`,
    context: 'This is the place where many learners guess factors and lose time. The question is testing disciplined structure, not luck.',
    learningIntent: 'Use the AC method to split the middle term and keep control of harder factorisation.',
    decoder: 'Do not guess the brackets. First compute the product of the leading coefficient and the constant, then look for the split that rebuilds the middle term.',
    whyThisPath: 'The K-method protects you from random guessing because it turns a messy-looking quadratic into a predictable grouping routine.',
    examinerFocus: 'AC value shown, middle term split correctly, grouped factorisation, and both roots stated.',
    methodPath: [
      'Identify the leading coefficient, middle coefficient, and constant.',
      'Multiply the leading coefficient by the constant to create the AC target.',
      'Find two numbers whose product is the AC target and whose sum is the middle coefficient.',
      'Rewrite the middle term, factor by grouping, and solve both linear factors.'
    ],
    successChecks: ['Your split middle terms combine back to the original middle coefficient.', 'The grouped brackets share a common binomial.', 'Both roots check in the original quadratic.'],
    patternKeys: ['kmethod_middle_term'],
    taskIds: ['task_kmethod'],
    expectedOutcome: { kind: 'roots', value: [r1, r2].sort((x, y) => x - y).join(', ') }
  });
}

function buildRationalQuestion(makeQuestion, index, offset) {
  const restrictions = [1, -2, 3, -4, 5, -6, 2, -3, 4, -5, 6, -1, 7, -7, 8, -8, 9, -9, 10, -10];
  const solutions = [5, 4, -1, 6, -3, 2, 7, -4, 1, 8, -2, 3, 9, -5, 10, -6, 11, -7, 12, -8];
  const d = restrictions[index];
  const s = solutions[index];
  const k = 2 + (index % 4);
  const b = k * (s - d) - s;
  return makeQuestion(offset + index, {
    subskill: 'Rational equation with restriction',
    difficulty: 'baseline',
    marks: 5,
    calculatorAllowed: false,
    prompt: `Solve: (x ${b >= 0 ? '+' : '-'} ${Math.abs(b)})/(x ${d >= 0 ? '-' : '+'} ${Math.abs(d)}) = ${k}, with x ${d >= 0 ? '!=' : '!='} ${d}`,
    context: 'A struggling learner often rushes to cross-multiply and forgets the restriction. This item trains the discipline that protects full marks.',
    learningIntent: 'Separate restriction work from solving work so invalid values never sneak into the final line.',
    decoder: 'A denominator containing the variable creates a banned value. Write that value first before multiplying through.',
    whyThisPath: 'Cross-multiplication is safe only after the restriction is recognised. That order stops you from presenting an impossible answer as final.',
    examinerFocus: 'Restriction stated, cross-multiplication done cleanly, and final answer checked against the banned value.',
    methodPath: [
      `State the restriction from the denominator: x cannot equal ${d}.`,
      'Multiply both sides by the denominator to remove the fraction.',
      'Collect the variable terms on one side and solve the linear equation.',
      'Compare your answer with the restriction and reject it only if it is banned.'
    ],
    successChecks: ['The restriction appears before the algebra starts.', 'No denominator remains after multiplying through.', 'The final value is not the banned value.'],
    patternKeys: ['fraction_lcm', 'algebra_simplify'],
    taskIds: ['task_fraction_lcm', 'task_algebra_simplify'],
    expectedOutcome: { kind: 'root', value: String(s) }
  });
}

function buildSimultaneousQuestion(makeQuestion, index, offset) {
  const pairs = [[2, 3], [4, -1], [-2, 5], [6, 2], [-3, -4], [5, 1], [7, -2], [-5, 3], [8, 4], [3, -6], [9, 2], [-4, 7], [10, -3], [1, 8], [-6, -1], [11, 5], [12, -4], [2, -7], [-8, 6], [4, 9]];
  const [x, y] = pairs[index];
  const a1 = 2 + (index % 3);
  const b1 = 1 + (index % 4);
  const a2 = 1 + ((index + 1) % 4);
  const b2 = index % 2 === 0 ? -(2 + (index % 3)) : 2 + (index % 3);
  const c1 = a1 * x + b1 * y;
  const c2 = a2 * x + b2 * y;
  return makeQuestion(offset + index, {
    subskill: 'Simultaneous linear equations',
    difficulty: 'baseline',
    marks: 6,
    calculatorAllowed: false,
    prompt: `Solve simultaneously: ${a1}x ${b1 >= 0 ? '+' : '-'} ${Math.abs(b1)}y = ${c1} and ${a2}x ${b2 >= 0 ? '+' : '-'} ${Math.abs(b2)}y = ${c2}`,
    context: 'This is an order question. The examiner wants to see whether you can choose elimination or substitution without losing structure.',
    learningIntent: 'Control two equations by choosing a deliberate elimination route and showing each line separately.',
    decoder: 'Look at the coefficients and decide which variable can be removed most cleanly. Do not mix methods halfway through.',
    whyThisPath: 'Elimination is efficient here because one variable can be aligned quickly, reducing the system to one clean linear equation.',
    examinerFocus: 'Aligned coefficients, a correct elimination line, back-substitution, and the ordered pair written at the end.',
    methodPath: [
      'Choose the variable that is easiest to eliminate and align the coefficients if needed.',
      'Add or subtract the equations to remove that variable.',
      'Solve the remaining linear equation for the surviving variable.',
      'Substitute back into one original equation and write the ordered pair.'
    ],
    successChecks: ['Only one variable remains after elimination.', 'Back-substitution uses an original equation, not a changed one.', 'The ordered pair satisfies both equations.'],
    taskIds: ['task_algebra_simplify'],
    expectedOutcome: { kind: 'ordered_pair', value: `(${x}, ${y})` }
  });
}

function buildInequalityQuestion(makeQuestion, index, offset) {
  const pairs = [[-4, 2], [-3, 5], [1, 6], [-6, -1], [2, 7], [-5, 4], [0, 3], [-2, 8], [5, 9], [-7, 1], [3, 10], [-8, -2], [4, 11], [-9, 2], [6, 12], [-10, 0], [7, 13], [-11, 3], [8, 14], [-12, 4]];
  const signs = ['<=', '<', '>=', '>'];
  const [a, b] = pairs[index];
  const sign = signs[index % signs.length];
  const c = -(a + b);
  const d = a * b;
  let interval = '';
  if (sign === '<=' || sign === '<') {
    interval = `${Math.min(a, b)} ${sign === '<=' ? '<=' : '<'} x ${sign === '<=' ? '<=' : '<'} ${Math.max(a, b)}`;
  } else {
    interval = `x ${sign === '>=' ? '<=' : '<'} ${Math.min(a, b)} or x ${sign === '>=' ? '>=' : '>'} ${Math.max(a, b)}`;
  }
  return makeQuestion(offset + index, {
    subskill: 'Quadratic inequality',
    difficulty: 'exam',
    marks: 5,
    calculatorAllowed: false,
    prompt: `Solve the inequality: x^2 ${c >= 0 ? '+' : '-'} ${Math.abs(c)}x ${d >= 0 ? '+' : '-'} ${Math.abs(d)} ${sign} 0`,
    context: 'This is a sign-chart question. Many learners find the roots and stop too early; the examiner is testing interval thinking, not just solving.',
    learningIntent: 'Translate roots into a sign chart and then into a valid interval statement.',
    decoder: 'Roots are not the final answer here. They are only the boundary markers for your sign analysis.',
    whyThisPath: 'A sign chart is compulsory because inequalities ask where the expression is positive or negative, not only where it equals zero.',
    examinerFocus: 'Factorisation, critical values, interval testing, and a correct final set statement.',
    methodPath: [
      'Factor the quadratic and identify the boundary values.',
      'Mark the boundaries on a number line in order.',
      'Test one point in each interval to decide the sign of the expression.',
      'Write the interval or intervals that satisfy the inequality sign.'
    ],
    successChecks: ['Boundary points are ordered correctly on the number line.', 'You state whether endpoints are included or excluded.', 'The interval matches the original sign.'],
    taskIds: ['task_kmethod'],
    expectedOutcome: { kind: 'interval', value: interval }
  });
}

function buildFormulaQuestion(makeQuestion, index, offset) {
  const coefficients = [
    [2, -3, -4], [3, 1, -2], [2, 5, -3], [4, -4, -1], [3, -7, 2], [5, 2, -3], [2, -1, -6], [3, 4, -5], [4, 3, -2], [2, 7, 1],
    [3, -5, -1], [5, -6, 2], [2, 9, -4], [3, 2, -7], [4, -1, -3], [5, 7, -2], [2, -7, 5], [3, -2, -8], [4, 5, -6], [5, -3, 1],
    [2, 11, -5], [3, -8, 4], [4, 7, -1], [5, 4, -7], [2, -9, 2]
  ];
  const [a, b, c] = coefficients[index];
  const discriminant = b * b - 4 * a * c;
  const root1 = (-b + Math.sqrt(discriminant)) / (2 * a);
  const root2 = (-b - Math.sqrt(discriminant)) / (2 * a);
  return makeQuestion(offset + index, {
    subskill: 'Quadratic formula routine',
    difficulty: 'exam',
    marks: 5,
    calculatorAllowed: true,
    prompt: `Solve using the quadratic formula: ${a}x^2 ${b >= 0 ? '+' : '-'} ${Math.abs(b)}x ${c >= 0 ? '+' : '-'} ${Math.abs(c)} = 0`,
    context: 'This item checks whether you can stay organised when factorising is not obviously the cleanest route.',
    learningIntent: 'Treat the formula as a calm checklist: substitute carefully, evaluate the discriminant, and state both solutions.',
    decoder: 'Once the structure is in standard form, the next decision is formula discipline, not guessing factors.',
    whyThisPath: 'The formula guarantees both solutions and protects marks when the factor pattern is not immediate.',
    examinerFocus: 'Values of a, b, and c identified correctly, discriminant handled cleanly, and both roots written.',
    methodPath: [
      'Rewrite the equation in standard quadratic form if needed.',
      'Identify the values of the leading coefficient, middle coefficient, and constant.',
      'Substitute those values into the quadratic formula with brackets around the negative middle coefficient.',
      'Simplify both branches and state the two roots clearly.'
    ],
    successChecks: ['The negative of the middle coefficient is bracketed correctly.', 'The discriminant stays accurate.', 'Both branches of the formula are used.'],
    taskIds: ['task_kmethod'],
    expectedOutcome: { kind: 'roots_decimal', value: `${decimal(root1, 3)}, ${decimal(root2, 3)}` }
  });
}

function buildSimplifyQuestion(makeQuestion, index, offset) {
  const values = [
    [2, 8, 3, 1], [3, 12, -2, 2], [4, 16, 5, 3], [5, 20, -4, 4], [6, 18, 7, 2], [7, 21, -3, 3], [8, 24, 9, 4], [9, 27, -5, 1], [10, 30, 11, 5], [11, 33, -6, 2],
    [12, 36, 13, 3], [13, 39, -7, 4], [14, 42, 15, 5], [15, 45, -8, 1], [16, 48, 17, 2], [18, 54, -9, 3], [20, 60, 19, 4], [22, 66, -10, 5], [24, 72, 21, 2], [26, 78, -11, 3]
  ];
  const [a, b, c, d] = values[index];
  const numeratorFactor = a;
  const denominatorFactor = b;
  const topShift = c;
  const restricted = d;
  const simplifiedNumerator = numeratorFactor / denominatorFactor;
  return makeQuestion(offset + index, {
    subskill: 'Simplify with restrictions',
    difficulty: 'foundation',
    marks: 4,
    calculatorAllowed: false,
    prompt: `Simplify and state restrictions: (${numeratorFactor}x(x ${topShift >= 0 ? '+' : '-'} ${Math.abs(topShift)}))/(${denominatorFactor}(x ${restricted >= 0 ? '-' : '+'} ${Math.abs(restricted)}))`,
    context: 'This is a cancellation-discipline question. The examiner is checking whether you cancel factors only, while keeping the original restriction visible.',
    learningIntent: 'Separate factors from terms and protect the domain restriction even after simplifying.',
    decoder: 'Anything joined by multiplication can cancel if it is a full common factor. Single terms connected by addition or subtraction cannot cancel.',
    whyThisPath: 'Factor language keeps the algebra honest and stops the most common simplification leak.',
    examinerFocus: 'Restriction from the denominator, factor-aware cancellation, and a simplified final expression.',
    methodPath: [
      'State the banned value from the denominator before you cancel anything.',
      'Look for full common factors between numerator and denominator.',
      'Cancel only those full factors and simplify the remaining constants.',
      'Rewrite the simplified expression with the original restriction still attached.'
    ],
    successChecks: ['The banned value is written before cancellation.', 'Only full factors are cancelled.', 'The restriction is still visible at the end.'],
    patternKeys: ['algebra_simplify'],
    taskIds: ['task_algebra_simplify'],
    expectedOutcome: { kind: 'simplified_form', value: `${decimal(simplifiedNumerator, 3)}x(x ${topShift >= 0 ? '+' : '-'} ${Math.abs(topShift)})/(x ${restricted >= 0 ? '-' : '+'} ${Math.abs(restricted)}) with x != ${restricted}` }
  });
}

function generate(context) {
  const makeQuestion = createQuestionFactory(topic, context);
  const questions = [];
  range(25).forEach((index) => questions.push(buildFactorQuestion(makeQuestion, index)));
  range(20).forEach((index) => questions.push(buildKMethodQuestion(makeQuestion, index, questions.length)));
  range(20).forEach((index) => questions.push(buildRationalQuestion(makeQuestion, index, questions.length)));
  range(20).forEach((index) => questions.push(buildSimultaneousQuestion(makeQuestion, index, questions.length)));
  range(20).forEach((index) => questions.push(buildInequalityQuestion(makeQuestion, index, questions.length)));
  range(25).forEach((index) => questions.push(buildFormulaQuestion(makeQuestion, index, questions.length)));
  range(20).forEach((index) => questions.push(buildSimplifyQuestion(makeQuestion, index, questions.length)));
  return { topic, questions };
}

module.exports = {
  topic,
  generate
};
