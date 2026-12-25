<h1 align="center">Unlimited Opus 5.5</h1>

<p align="center">
  A Google Chrome extension that pairs the <b>Opus 5.5</b> preset with <b>Work unlimited</b> mode.<br>
  Choose a model, adjust reasoning effort, and save files directly from chat.
</p>

<p align="center">
  <img alt="Google Chrome" src="https://img.shields.io/badge/Google_Chrome-4285F4?style=flat-square&amp;logo=googlechrome&amp;logoColor=white">
  <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-2563EB?style=flat-square">
  <img alt="Version 1" src="https://img.shields.io/badge/Version-1-0891B2?style=flat-square">
  <img alt="English and Russian interface" src="https://img.shields.io/badge/UI-EN_%C2%B7_RU-0F766E?style=flat-square">
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#install-in-google-chrome"><b>Install in Chrome</b></a> ·
  <a href="#verify-the-installation">Verify the installation</a> ·
  <a href="#faq">FAQ</a>
</p>

## Features

The extension adds a floating panel to the chat page. Collapse it to keep the selected model and the `ON` or `OFF` indicator visible while you work.

| Feature | What it does |
| --- | --- |
| **Opus 5.5** | Select `claude-opus-5-5` from four model presets. The default preset is `claude-opus-5-6`. |
| **Work unlimited** | Tries to keep the conversation going when a Work session reaches its quota. Actual model access and usage limits still depend on your account. |
| **Reasoning effort** | Choose `low`, `medium`, `high`, `xhigh`, or `max`. The default is `high`. |
| **One-click downloads** | Save files directly from a reply, including HTML files that Chrome would usually open in a new tab. |
| **Large files** | Ask the model to write large files in smaller sections and check the result when it finishes. |
| **Interface language** | Switch between English and Russian with the `EN` and `RU` buttons. |
| **Saved preferences** | The panel remembers your settings and screen position when you reload the page. |

> [!NOTE]
> Downloading a file again may overwrite an existing file with the same name.

## Install in Google Chrome

### 1. Locate the extension folder

Download the extension files from this repository and keep them together in one folder. You can load the extension directly into Chrome without a build step or additional dependencies.

If you downloaded the entire repository, find the folder containing this README. Look for these files together.

```text
extension/
├── README.md
├── manifest.json
├── forcer_main.js
├── bridge.js
├── sw.js
└── icon.png
```

> [!IMPORTANT]
> Chrome loads the extension directly from this folder. Keep it in the same location after installation.

### 2. Load the extension

1. Paste the following address into Chrome’s address bar and press <kbd>Enter</kbd>.

   ```text
   chrome://extensions/
   ```

2. Turn on **Developer mode** in the upper-right corner.
3. Click **Load unpacked** at the top of the page.
4. Open the folder containing both `README.md` and `manifest.json`, then click **Select Folder**.

## Verify the installation

Reload your chat tab. On first launch, the panel appears in the lower-right corner of the page. The interface starts in Russian. Click **EN** near the top of the panel to switch to English.

| Where to look | What you should see |
| --- | --- |
| `chrome://extensions/` | The extension card with its toggle switched on. |
| Chat page | A floating panel with **Model** and **reasoningEffort** menus. |
| Panel header | The selected model and an `ON` or `OFF` indicator. |

> [!TIP]
> Drag the panel by its title bar to move it. Click **−** to collapse it, then click its name to expand it again.

## FAQ

<details>
<summary><b>Why can’t Chrome find manifest.json?</b></summary>

Check that `manifest.json`, `forcer_main.js`, and this `README.md` are in the same folder. Chrome’s folder picker may hide individual files. Select the folder itself.

</details>

<details>
<summary><b>The extension is enabled. Why can’t I see the panel?</b></summary>

Refresh the chat tab. If the panel still doesn’t appear, open `chrome://extensions/` and click the circular reload icon on the extension card. Refresh the chat tab again.

</details>

<details>
<summary><b>What does OFF mean?</b></summary>

The indicator tells you whether the panel applies your model and reasoning settings to outgoing messages. When it shows `OFF`, the chat uses its own settings. The extension stays enabled in Chrome.

</details>

## Author

**Badd1ken** — [github.com/Badd1ken](https://github.com/Badd1ken)
