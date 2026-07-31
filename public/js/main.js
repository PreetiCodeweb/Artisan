// Shared nav/header behavior — used on every page.
document.addEventListener('DOMContentLoaded', () => {
  const header = document.getElementById('siteHeader');
  if (header) {
    window.addEventListener('scroll', () => {
      header.classList.toggle('scrolled', window.scrollY > 40);
    });
  }

  const burger = document.getElementById('burgerBtn');
  const mobileNav = document.getElementById('mobileNav');
  const closeNav = document.getElementById('closeNav');
  if (burger && mobileNav) {
    burger.addEventListener('click', () => mobileNav.classList.add('open'));
    closeNav.addEventListener('click', () => mobileNav.classList.remove('open'));
    mobileNav.querySelectorAll('a').forEach((a) =>
      a.addEventListener('click', () => mobileNav.classList.remove('open'))
    );
  }
});

// Small reusable toast + footer "quick enquiry" handler (present on every page)
function showToast(message, isError = false) {
  let toast = document.getElementById('siteToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'siteToast';
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.toggle('error', isError);
  toast.classList.add('show');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.remove('show'), 4000);
}

document.addEventListener('DOMContentLoaded', () => {
  const footerForm = document.getElementById('quickEnquiryForm');
  if (!footerForm) return;

  footerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = footerForm.querySelector('[name="name"]').value;
    const email = footerForm.querySelector('[name="email"]').value;
    const message = footerForm.querySelector('[name="message"]').value;

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, message }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Something went wrong.');
      showToast(data.message || "Thanks — I'll get back to you soon!");
      footerForm.reset();
    } catch (err) {
      showToast(err.message, true);
    }
  });
});
