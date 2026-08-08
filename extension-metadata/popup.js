document.getElementById('open-sp')?.addEventListener('click', async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.windowId != null) {
      await chrome.sidePanel.open({ windowId: tab.windowId });
      window.close();
    }
  } catch (e) {
    console.warn('[MDG] open side panel failed', e);
  }
});
