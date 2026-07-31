document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('commissionForm');
  const success = document.getElementById('commissionSuccess');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = form.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending…';

    try {
      const formData = new FormData(form);
      const res = await fetch('/api/commissions', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Something went wrong.');

      form.style.display = 'none';
      success.classList.add('show');
      success.querySelector('p').textContent = data.message;
    } catch (err) {
      showToast(err.message, true);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Submit Request';
    }
  });
});
