import { openModal } from "./modal.js";

export function openTeacherDesk(dom){
  openModal(dom, "Teacher's Desk", `
    <div class="panel rounded-xl p-3">
      <div class="text-sm font-semibold">Why this quote matters</div>
      <div class="text-xs text-amber-100/70 mt-2">It reminds us that struggle is not the enemy. The enemy is wasting the struggle by skipping the method.</div>
    </div>
    <div class="panel rounded-xl p-3 mt-3">
      <div class="text-sm font-semibold">Letter from the teacher</div>
      <div class="text-xs text-amber-100/70 mt-2">When you work slowly and correctly, you are worthy of your effort. You prove to yourself that pressure does not decide your marks ? your method does.</div>
      <div class="text-xs text-amber-100/70 mt-2"><b>Question:</b> Which step do you skip when you feel rushed, and how will you fix it today?</div>
    </div>
  `);
}
