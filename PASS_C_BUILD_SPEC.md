# Pass C Build Specification

## Purpose
Pass C resets the lecturer experience from a long scrolling admin form into a guided instructional console for NSC Maths Paper 1 and Paper 2 mastery.

The system must support five lecturer actions:
1. identify the highest-priority learner problem
2. assign the right full pack
3. assess leaks versus marks earned
4. decide intervention versus next attempt
5. move the learner toward topic mastery, cycle closure, and final paper readiness

## Locked Decisions
1. `Step Lab` default is a full pack.
2. `Decoder / Interpreter` content is reusable first, then editable per task.
3. After 3 failed attempts, optional practice stays available, but guided lessons and CBT framing become top priority and lecturer intervention is triggered.
4. `Cycle Closure` is standardized, with lecturer variants allowed.
5. Library extraction starts with lessons first.
6. Lecturer-side upload and extraction is required.
7. Raw diagnostics stay available for the developer-lecturer, but inside a controlled `Dev / Diagnostics` drawer.

## Product Goals
1. Reduce scrolling and cognitive overload.
2. Collapse non-primary information by default.
3. Prepopulate lecturer setup and task design wherever possible.
4. Make Step Lab library-driven, not blank-form driven.
5. Expose mastery rules and intervention logic clearly.
6. Create a lesson-first upload and extraction path to build the Paper 1 library.
7. Prepare a stable V1 pilot for 4 students over 3 weeks.

## Non-Goals For Pass C
1. Full memo and marking-guideline automation for all topics.
2. Full analytics backend beyond the current frontend expert metrics.
3. Fully open-ended question authoring as the primary workflow.

## UX Principles
1. One active task per screen.
2. One expanded accordion per major section by default.
3. Defaults first, manual editing second.
4. Library-first, custom-second.
5. Post-submission feedback only.
6. Teaching UI and diagnostics UI must not compete for attention.
7. Global visibility preferences must be available:
   - `Show Instructions`
   - `Show Explanations`
   - `Compact Mode`
   - `Expert Mode`
   - `Show Dev Diagnostics`

## Global Shell
The global shell must include:
1. sticky top rail
2. sticky subheader per tab
3. learner and lecturer context
4. current phase
5. next action
6. active pack timer, if running

Top rail fields:
1. lecturer identity
2. learner identity
3. active paper
4. current phase
5. intervention status
6. next action
7. timer

## Tab Structure

### Overview
Visible by default:
1. `Active Context`
2. `Next Best Action`
3. `Mastery Snapshot`
4. `Intervention Alerts`
5. `Recent Evidence`

Accordion sections:
1. `Current Risks`
2. `Recent Attempts`
3. `Recent Feedback`
4. `Assigned Packs`
5. `Lecturer Setup`
6. `Dev / Diagnostics`

Primary CTA logic:
1. no active topic pack -> `Start Baseline Pack`
2. failed attempts and no intervention lock -> `Open Guided Recovery Pack`
3. cycle closure ready -> `Launch Cycle Closure`
4. topic complete -> `Assign Next Topic`

### Diagnose
Structure:
1. accordion level 1: `Paper 1`, `Paper 2`
2. accordion level 2: topic rows

Collapsed topic row shows:
1. topic title
2. exam weight
3. comfort state
4. confidence
5. latest score
6. attempts used
7. mastery status
8. action badge

Expanded topic row shows:
1. comfort selection
2. confidence input
3. lecturer note
4. leak pattern summary
5. suggested lesson pack
6. suggested decoder pack
7. suggested CBT framing
8. intervention state
9. assign next pack action

Sort order:
1. intervention required
2. low confidence + low score
3. no baseline yet
4. in progress
5. mastered

### Step Lab
Step Lab becomes a full-pack task builder.

Accordion sections:
1. `Task Setup`
2. `Question Pack`
3. `Question Briefs`
4. `Session Timer`
5. `Step Mapping`
6. `Submission`
7. `Review Outcome`

#### Task Setup
Fields:
1. paper
2. topic
3. task type
4. test level
5. lecturer variant toggle
6. learner readiness summary

Task types:
1. `Baseline Pack`
2. `Guided Recovery Pack`
3. `Drill Pack`
4. `Cycle Closure`
5. `Paper Segment`

#### Question Pack
Selection priority:
1. suggested library pack
2. library pack with lecturer variant
3. new question creation

Filters:
1. paper
2. topic
3. test level
4. learner leaks
5. learner performance history

#### Question Briefs
Each selected question or pack item must include:
1. question paper
2. common traps and examiner leaks
3. decoder / interpreter
4. mark allocation
5. verbal step language only
6. examiner wording cues
7. a print-only brief surface for paper working without interface chrome

#### Session Timer
Timer scope:
1. entire pack
2. not individual question

Timer types:
1. `Topic Pack Timer`
2. `Cycle Closure Timer`
3. `Paper Segment Timer`

#### Step Mapping
For each question:
1. prefilled mark-bearing steps
2. optional support steps
3. lecturer may edit, reorder, remove, or add

Input sources:
1. topic
2. question type
3. test level
4. memo pattern
5. expected marks

#### Submission
Before submission the learner sees:
1. question paper
2. common traps and leaks
3. decoder / interpreter
4. mark allocation and step language

After submission the learner and lecturer see:
1. percentage
2. per-question performance
3. leak report
4. what was done well
5. drills to cover leaks
6. confidence-building tasks
7. transfer opportunities
8. next suggested task if score >= 85%

### Support
Accordion sections:
1. `Performance Summary`
2. `What Earned Marks`
3. `Where Marks Were Lost`
4. `Leak Map`
5. `Decoder / Interpreter Gaps`
6. `Drills and Confidence Build`
7. `Mastery Transfer`
8. `Next Task`

Student-facing hierarchy rules:
1. mobile-first ordering must surface one lead action card before deeper detail
2. long support stacks must collapse into clearer reading sections
3. print output must favor content sheets, not interface controls

Rules:
1. score >= 85 -> show `Eligible for Next Suggested Task`
2. score < 85 and attempts < 3 -> show retry guidance
3. score < 85 and attempts = 3 -> intervention required, optional practice still allowed

### Roadmap
Roadmap is a mastery governance board.

Each topic row shows:
1. topic
2. 85% pass count `X / 4`
3. scored attempts `Y / 3`
4. latest result
5. intervention status
6. cycle closure status
7. next assigned task

Paper summary shows:
1. topics completed
2. topics blocked
3. cycle closures passed
4. paper segment readiness

Student-facing hierarchy rules:
1. the first visible block must answer `What do I do now?`
2. mobile view should surface one next-task action before broader roadmap detail
3. supporting detail can remain, but not above the lead action card

## Delivered In The Current Pass
1. Step Lab includes a print-pack brief surface for paper-based working.
2. Student `Roadmap` now leads with a focused next-action card.
3. Student `Support` now leads with a focused read-first card and cleaner stack order.
4. Invite-only auth keeps student login visible while hiding self-signup on live.
5. Auth E2E and auth visual coverage were rerun and refreshed to the current surface.

## Academic Rule Engine

### Topic Mastery
To pass a topic:
1. pass at least 4 exam-level questions
2. each at >= 85%

### Attempt Rule
Per scored question:
1. maximum 3 attempts to reach 85%

### Intervention Rule
After the third failed scored attempt:
1. lecturer intervention required
2. optional practice still allowed
3. guided lessons and CBT framing become top priority

### Cycle Closure
1. standardized 150-mark NSC-style assessment
2. lecturer variant allowed
3. must be passed before the topic family is closed

### Paper Completion
Requires:
1. all topics covered
2. all topic mastery thresholds met
3. all cycle closures passed

### Final Paper Segment
After paper completion:
1. harder integrated paper segment
2. broken by topic per paper
3. each topic group counted as 100 marks in readiness planning

## Lecturer Setup Model
Prepopulated, editable lecturer defaults:
1. default paper focus
2. default pack type
3. default test level
4. default timer style
5. explanation visibility
6. instruction visibility
7. compact mode
8. variant editing enabled or disabled
9. intervention strictness
10. mastery target visibility

Actions:
1. `Save My Defaults`
2. `Apply to Current Learner`
3. `Reset to Standard`

## Library Intake And Extraction

### Intake Workflow
1. upload raw HTML to intake
2. parse and extract
3. normalize structure
4. lecturer review
5. publish to library
6. purge raw upload after approval

### Extraction Priority
Lessons first.

### Lesson Extraction Targets
1. title
2. topic
3. paper
4. lesson type
5. summary
6. teaching steps
7. common patterns
8. decoder cues
9. likely leaks
10. drills
11. CBT framing if present

### Later Extraction Targets
1. feedback patterns
2. answer and memo extraction
3. step-to-mark mapping

## Warning And Alert Model
Warnings must produce:
1. lecturer-safe UI warning
2. detailed diagnostics drawer output
3. logged event for developer follow-up

Pass C target:
1. provisioning issues logged via `error_logs`
2. ingestion issues logged via `error_logs`
3. future notifier hook for email or webhook

## Visual Design Direction
1. no giant full-height forms by default
2. one expanded accordion at a time
3. summary rows must be scannable
4. strong distinction between action, analysis, and diagnostics
5. phase-specific color cues without clutter

## Expert Critic Loop
Track:
1. time to assign first pack
2. scroll depth per tab
3. accordion expansion behavior
4. abandoned Step Lab builds
5. suggested pack adoption rate
6. intervention trigger frequency
7. mastery velocity
8. cycle closure pass rate

## Implementation Slices

### Slice 1
1. global preferences
2. accordion primitives
3. dev diagnostics drawer
4. startup warning surface

### Slice 2
1. Overview restructure
2. command-center layout
3. removal of long stacked content

### Slice 3
1. Diagnose accordion by paper and topic
2. urgency sorting
3. compact topic summary rows

### Slice 4
1. Step Lab full-pack builder
2. pack timer
3. question-pack selector
4. prefilled step maps

### Slice 5
1. Support post-submit coaching sections
2. leak map
3. next-task logic

### Slice 6
1. Roadmap mastery governance
2. 4-pass topic rule
3. 3-attempt intervention logic
4. cycle closure readiness states

### Slice 7
1. lecturer upload UI
2. HTML intake extraction
3. review-and-publish flow
4. source purge after approval

## Acceptance Criteria
1. No main tab requires long-form scrolling for the primary action path.
2. Step Lab can build a full pack from the library without manual question creation.
3. Timer runs at full-pack scope.
4. Topic mastery and intervention rules are visible in Roadmap and Support.
5. Lecturer setup is prepopulated and editable.
6. Intake workflow supports upload, extraction, review, publish, and purge.
7. Diagnostics remain available but do not clutter the teaching flow.

## Pass C Implementation Rule
1. New Pass C behavior must be added through focused modules under `src/portal/*`.
2. `src/portal-app.js` remains orchestration only and must not absorb new feature-heavy helper blocks.
3. Shared interaction patterns, including diagnostics and accordion behavior, must be reusable.
