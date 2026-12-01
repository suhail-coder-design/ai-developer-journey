// Select all task checkboxes and the status counter element
const checkboxes = document.querySelectorAll('.goal-checkbox');
const goalsStatus = document.getElementById('goals-status');

// Update the "X of Y completed" text
function updateGoalsStatus() {
  const totalGoals = checkboxes.length;
  const completedGoals = document.querySelectorAll('.goal-checkbox:checked').length;
  goalsStatus.textContent = `${completedGoals} of ${totalGoals} completed`;
}

// Listen for changes on each checkbox
checkboxes.forEach((checkbox) => {
  checkbox.addEventListener('change', () => {
    const goalItem = checkbox.closest('.goal-item');

    // Add or remove the "completed" CSS class based on checkbox state
    if (goalItem) {
      goalItem.classList.toggle('completed', checkbox.checked);
    }

    updateGoalsStatus();
  });
});

// Initialize the counter when the page loads
updateGoalsStatus();
