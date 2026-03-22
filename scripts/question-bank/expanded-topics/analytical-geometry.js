const { range, decimal, createQuestionFactory } = require('../shared');

const topic = {
  id: 'analytical_geometry',
  title: 'Analytical Geometry',
  sourceRefs: ['src_mastery_blueprint', 'src_tasks_bank']
};

function generate(context) {
  const makeQuestion = createQuestionFactory(topic, context);
  const questions = [];

  range(40).forEach((index) => {
    const x1 = 1 + index;
    const y1 = 3 + (index % 7);
    const x2 = -2 - index;
    const y2 = 10 + (index % 9);
    const m = decimal((y2 - y1) / (x2 - x1), 3);
    questions.push(makeQuestion(null, {
      subskill: 'Gradient',
      difficulty: index < 15 ? 'foundation' : 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `Find the gradient of the line through A(${x1}, ${y1}) and B(${x2}, ${y2}).`,
      context: 'This is a structure-first coordinate question.',
      learningIntent: 'Use the slope formula with bracket discipline.',
      decoder: 'Write the slope formula before substituting coordinates.',
      whyThisPath: 'The formula protects sign accuracy during substitution.',
      examinerFocus: 'Correct formula use and correct final gradient.',
      methodPath: ['Write the slope formula.', 'Substitute both coordinates using brackets.', 'Simplify numerator and denominator.', 'State the gradient.'],
      successChecks: ['Coordinates are substituted in the correct order.', 'Signs are handled with brackets.', 'The final gradient is simplified.'],
      expectedOutcome: { kind: 'value', value: m }
    }));
  });

  range(35).forEach((index) => {
    const m = 2 + (index % 6);
    const x = -4 + index;
    const y = 3 + (index % 10);
    const c = y - m * x;
    questions.push(makeQuestion(null, {
      subskill: 'Equation of line',
      difficulty: 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `Find the equation of the line with gradient ${m} passing through (${x}, ${y}).`,
      context: 'This asks for the link between point information and line structure.',
      learningIntent: 'Use a point and a gradient to construct a line equation.',
      decoder: 'A straight line needs a slope and one point.',
      whyThisPath: 'Point-slope logic converts the geometric description into an equation cleanly.',
      examinerFocus: 'Correct substitution into the line form and correct final equation.',
      methodPath: ['Use point-slope or slope-intercept form.', 'Substitute the point and gradient.', 'Solve for the constant if needed.', 'Write the final equation.'],
      successChecks: ['The given point satisfies the final equation.', 'The gradient matches the coefficient of x.', 'The line is written clearly.'],
      expectedOutcome: { kind: 'equation', value: `y = ${m}x ${c >= 0 ? '+' : '-'} ${Math.abs(c)}` }
    }));
  });

  range(35).forEach((index) => {
    const x1 = 2 + index;
    const y1 = -3 + (index % 8);
    const x2 = 8 + index;
    const y2 = 5 + (index % 9);
    const midX = decimal((x1 + x2) / 2, 2);
    const midY = decimal((y1 + y2) / 2, 2);
    questions.push(makeQuestion(null, {
      subskill: 'Midpoint',
      difficulty: 'foundation',
      marks: 3,
      calculatorAllowed: false,
      prompt: `Find the midpoint of the line segment joining A(${x1}, ${y1}) and B(${x2}, ${y2}).`,
      context: 'This is a coordinate average question.',
      learningIntent: 'Treat midpoint as the average of the x-values and y-values separately.',
      decoder: 'Midpoint means halfway in both the horizontal and vertical directions.',
      whyThisPath: 'Averaging coordinates gives the exact halfway point directly.',
      examinerFocus: 'Correct midpoint formula and correct coordinate pair.',
      methodPath: ['Average the x-coordinates.', 'Average the y-coordinates.', 'Write the midpoint as an ordered pair.', 'Check that it lies between the two points.'],
      successChecks: ['Both coordinates are averaged separately.', 'The midpoint is written as a coordinate pair.', 'The point lies between A and B.'],
      expectedOutcome: { kind: 'point', value: `(${midX}, ${midY})` }
    }));
  });

  range(40).forEach((index) => {
    const x1 = -3 + index;
    const y1 = 2 + (index % 7);
    const x2 = 5 + index;
    const y2 = 10 + (index % 8);
    const distance = decimal(Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2), 3);
    questions.push(makeQuestion(null, {
      subskill: 'Distance and relationship',
      difficulty: 'exam',
      marks: 4,
      calculatorAllowed: true,
      prompt: `Calculate the distance between A(${x1}, ${y1}) and B(${x2}, ${y2}). Then state one reason why the distance formula is connected to Pythagoras.`,
      context: 'This is formula plus meaning.',
      learningIntent: 'Link the distance formula to the right-triangle structure behind it.',
      decoder: 'Horizontal and vertical changes form the legs of a right triangle.',
      whyThisPath: 'Pythagoras on the coordinate differences produces the distance formula.',
      examinerFocus: 'Correct substitution into the distance formula and a correct reason.',
      methodPath: ['Find the horizontal change.', 'Find the vertical change.', 'Apply the distance formula.', 'Explain the right-triangle connection.'],
      successChecks: ['Both differences are correct.', 'Squares are applied before adding.', 'The explanation mentions a right triangle.'],
      expectedOutcome: { kind: 'value_and_reason', value: `${distance}; connected to Pythagoras through horizontal and vertical legs` }
    }));
  });

  return { topic, questions };
}

module.exports = { topic, generate };
