# V1 Pilot Plan

## Purpose
Release V1 to 4 students for 3 weeks, observe real use, maintain actively, and refine before broader rollout.

## Pilot Outcome Targets
1. validate the full-pack lecturer workflow
2. validate lesson-first library usefulness
3. validate intervention triggers after 3 failed attempts
4. validate topic mastery tracking toward cycle closure
5. identify friction before scaling to a larger student group

## Pilot Cohort
1. 4 NSC Maths students
2. mixed readiness levels where possible
3. at least one learner likely to need intervention flow
4. at least one learner likely to progress into cycle closure within the pilot period

## Pilot Duration
3 weeks

### Week 0
1. final build review
2. lecturer setup defaults
3. verify library packs for initial target topics
4. verify diagnostics and live health
5. confirm learner onboarding steps

### Week 1
1. baseline pack assignment
2. confidence and comfort mapping
3. first full-pack submissions
4. first support and drill cycles

### Week 2
1. guided recovery packs
2. optional practice plus CBT framing where needed
3. intervention handling for learners who reach 3 failed attempts
4. roadmap and mastery tracking review

### Week 3
1. mastery checks
2. cycle closure preparation or attempt
3. lecturer review of friction points
4. release decision for broader cohort

## Operational Checklist Before Pilot
1. Supabase schema fully provisioned
2. lesson upload and extraction path working
3. core lecturer tabs stable
4. error logging functional
5. test suite passing for auth and critical UI paths
6. Vercel production deployment stable

## Metrics To Watch
1. time to assign first pack
2. average scroll depth by tab
3. full-pack completion rate
4. suggested pack adoption rate
5. topic pass progression toward 4 successful passes at 85% *(note: current code `PASS_THRESHOLD` is `80%`; align explicitly before pilot start)*
6. intervention trigger rate after 3 failures
7. cycle closure readiness rate
8. defect rate and recovery time

## Maintenance Model During Pilot
1. daily review of errors and critical warnings
2. fast fixes for blockers
3. controlled UI changes only
4. no large structural scope additions during active pilot unless a blocker forces it

## Review Cadence
1. daily quick operational review
2. twice-weekly lecturer workflow critique
3. end-of-week summary for student behavior and defects
4. final 3-week review for V1.1 decisions

## Defect Severity Rules
1. `P0`: cannot assign, submit, or review a pack
2. `P1`: incorrect scoring or broken intervention logic
3. `P2`: major friction that slows lecturer workflow
4. `P3`: polish or non-blocking visual issues

## Release Gate For Pilot Start
Pilot may start only if:
1. core task assignment works
2. Step Lab full-pack submission works
3. Support review works
4. Roadmap state reflects mastery logic
5. diagnostics do not interfere with lecturer teaching flow

## Release Gate After Pilot
Broader release may happen only if:
1. no unresolved `P0`
2. no unresolved `P1` in scoring or intervention logic
3. lecturer can assign and review packs without heavy workaround
4. student task flow is understandable
5. library extraction is usable for lesson growth

## Risks
1. missing memo-backed step precision
2. incomplete lesson extraction quality
3. lecturer workflow drift if custom question creation becomes too common
4. provisioning issues disrupting live usage
5. too many mid-pilot UI changes

## Mitigations
1. keep library-first pack selection
2. keep dev diagnostics available but separate
3. log provisioning and extraction blockers
4. use standardized cycle closure templates
5. limit pilot changes to high-value fixes

## Pilot Deliverables
1. stable V1 production build
2. lecturer planning pack
3. initial Paper 1 lesson library
4. pilot review report after 3 weeks
