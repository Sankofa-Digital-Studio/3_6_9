### Optimization Prompt:

"Analyze this API route for Vercel Edge Functions. How can I optimize the Cold Start time? Gap Fill: Implement a caching strategy using stale-while-revalidate to minimize Supabase database calls for static NSC content like formula sheets."

### Database Hygiene Prompt:

"Review my Supabase query logic. Fair Assessment: Is there a risk of an N+1 query problem here? Refactor this to use a stored procedure (RPC) to reduce the data payload sent to students in Welkom who might be on a 3G connection."

### Auth Shield Prompt:

"Review my Supabase Row Level Security (RLS) policies. Fair Assessment: Can a student with a valid JWT theoretically access another student's feedback report in src/features/analysis? Tighten the policy to ensure strict data isolation."

### Integrity Check Prompt:

"Evaluate the server-side validation of this Math submission. Divine Alignment: How can I ensure the integrity of the data being written to the DB to prevent 'Grade Spoofing' or malicious injections? Anchor the logic in the principle of honesty (Proverbs 11:1)."

### UX Rescue Prompt:

"Critique this UI component in src/ui. Local Context: How does this layout behave on a small-screen mobile device (e.g., Hisense or older Samsung)? Gap Fill: Add an 'Offline Mode' indicator so students know if their math progress is being saved locally during load-shedding."

### Accessibility Prompt:

"Review the color contrast and font sizes in the Phekong Wellness shop. Fair Assessment: Is the 'Call to Action' clear enough for an older demographic? Suggest a 'High Contrast' mode that doesn't sacrifice the brand's aesthetic."

### Structural Review Prompt:

"Analyze the @workspace structure. Look at src/features/feedback and src/features/analysis. Gap Fill: Am I duplicating logic between these two modules? Suggest a way to centralize the 'NSC Marking Memo' logic to reduce the app's bundle size."

### Non-Generic Template Prompt:

"Generate a React Server Component template for a 'Math Memo Display.' Strict Rule: Do not use generic placeholders. Use real NSC-aligned terminology (e.g., 'Consistency Marking,' 'Method Marks'). Ensure it is optimized for Vercel's deployment limits."