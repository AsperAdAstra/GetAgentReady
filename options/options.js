const DEFAULTS = { autoRun: false, showBadge: false, scoreDisplay: 'numeric' };

async function loadSettings() {
  const stored = await chrome.storage.sync.get(DEFAULTS);
  document.getElementById('autoRun').checked = stored.autoRun;
  document.getElementById('showBadge').checked = stored.showBadge;
  document.getElementById('scoreDisplay').value = stored.scoreDisplay;
}

async function saveSettings() {
  const settings = {
    autoRun: document.getElementById('autoRun').checked,
    showBadge: document.getElementById('showBadge').checked,
    scoreDisplay: document.getElementById('scoreDisplay').value,
  };
  await chrome.storage.sync.set(settings);
  const msg = document.getElementById('saved-msg');
  msg.textContent = 'Saved!';
  setTimeout(() => { msg.textContent = ''; }, 2000);
}

document.getElementById('save').addEventListener('click', saveSettings);

document.getElementById('clearCache').addEventListener('click', async () => {
  await chrome.storage.session.clear();
  alert('Cached audit results cleared.');
});

loadSettings();
