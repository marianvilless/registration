/* Let signed-in students replace their temporary password. */
(() => {
  const waitForClient = callback => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (window.supabase?.auth?.updateUser) {
        clearInterval(timer);
        callback(window.supabase);
      } else if (Date.now() - started > 15000) clearInterval(timer);
    }, 100);
  };

  waitForClient(client => {
    async function addPasswordForm() {
      const workspace = document.querySelector('#studentWorkspace');
      if (!workspace || workspace.classList.contains('hidden') || workspace.querySelector('[data-change-password]')) return;
      const { data: { session } } = await client.auth.getSession();
      if (!session || session.user.app_metadata?.role === 'admin') return;

      const panel = document.createElement('section');
      panel.className = 'panel';
      panel.dataset.changePassword = 'true';
      panel.innerHTML = `<h2>Change password</h2>
        <p class="hint">For your security, replace your temporary password with a private password you do not use elsewhere.</p>
        <form data-password-form>
          <label>New password<input name="password" type="password" minlength="10" autocomplete="new-password" required></label>
          <label>Confirm new password<input name="confirm" type="password" minlength="10" autocomplete="new-password" required></label>
          <button type="submit" class="button outline">Update password</button>
          <p data-password-message role="status" aria-live="polite"></p>
        </form>`;
      workspace.append(panel);
      panel.querySelector('[data-password-form]').addEventListener('submit', async event => {
        event.preventDefault();
        const form = event.currentTarget;
        const button = form.querySelector('button[type="submit"]');
        const message = panel.querySelector('[data-password-message]');
        if (form.elements.password.value !== form.elements.confirm.value) {
          message.textContent = 'The passwords do not match.';
          return;
        }
        button.disabled = true;
        message.textContent = 'Updating password…';
        const { error } = await client.auth.updateUser({ password: form.elements.password.value });
        message.textContent = error ? `Could not update password: ${error.message}` : 'Password updated successfully.';
        if (!error) form.reset();
        button.disabled = false;
      });
    }

    const observer = new MutationObserver(addPasswordForm);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    addPasswordForm();
  });
})();
