// -----------------------------------------------------------------
// 0. (新) 辅助函数：检查受保护的 URL
// -----------------------------------------------------------------
function isProtectedUrl(url) {
  if (
    url.startsWith("chrome://") ||
    url.startsWith("https://chrome.google.com/") ||
    url.startsWith("chrome-extension://")
  ) {
    return true;
  }
  return false;
}

// -----------------------------------------------------------------
// 1. 核心功能：创建菜单
// -----------------------------------------------------------------

/**
 * 根据存储的短语列表和 *指定的数量* 创建动态右键菜单
 * @param {Array} phrases - 格式为 [{label: "...", value: "..."}]
 * @param {number} menuCount - 要在右键菜单中显示的数量
 */
function createDynamicContextMenus(phrases = [], menuCount = 10) {
  // 1. 移除所有旧的菜单
  chrome.contextMenus.removeAll(() => {
    // 2. 创建一个新的父菜单
    const parentId = "insertDynamicTextParent";
    chrome.contextMenus.create({
      id: parentId,
      title: "从列表插入短语...",
      contexts: ["editable"]
    });

    // 3. 检查是否有短语
    if (!phrases || phrases.length === 0) {
      chrome.contextMenus.create({
        id: "noPhrases",
        title: "(列表为空，请在插件选项中添加)",
        parentId: parentId,
        contexts: ["editable"],
        enabled: false
      });
      return;
    }

    // 4. 使用传入的 menuCount
    const itemsToShow = phrases.slice(0, menuCount);
    itemsToShow.forEach((item, index) => {
      const menuItemId = "insert-phrase-" + index;
      chrome.contextMenus.create({
        id: menuItemId,
        title: item.label,
        parentId: parentId,
        contexts: ["editable"]
      });
    });

    // 5. ... 更多项
    if (phrases.length > menuCount) {
      chrome.contextMenus.create({
        id: "moreItems",
        title: `(...还有 ${phrases.length - menuCount} 项，请使用弹窗搜索)`,
        parentId: parentId,
        contexts: ["editable"],
        enabled: false
      });
    }
  });
}

// -----------------------------------------------------------------
// 2. 核心功能：文本注入
// -----------------------------------------------------------------

/**
 * **** [已更新] ****
 * 这是一个可注入的函数，用于在当前焦点元素插入文本
 * (V4.6: 增加了事件模拟，以兼容 React/Vue/ArcGIS 等框架)
 * @param {string} text 
 */
function insertTextAtCursor(text) {
  const el = document.activeElement;
  if (!el) return;

  // 检查 <input> 和 <textarea>
  if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") {
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const val = el.value;
    const newVal = val.slice(0, start) + text + val.slice(end);

    // [关键] 使用 "native setter" 绕过 React/Vue 的值拦截
    // 这会强制设置值，即使它们有自定义的 setter
    const nativeSetter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype, "value"
    )?.set;

    if (nativeSetter) {
      nativeSetter.call(el, newVal);
    } else {
      el.value = newVal; // 传统回退
    }

    // 更新光标位置
    el.selectionStart = el.selectionEnd = start + text.length;

    // [关键] 手动触发事件，通知框架 "值已改变"
    el.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
    el.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
    el.focus();

  }
  // 检查 contentEditable 元素 (如富文本框)
  else if (el.isContentEditable) {
    // execCommand 是老办法，但对 contentEditable 仍然最有效
    document.execCommand('insertText', false, text);

    // [关键] 同样触发事件
    el.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
    el.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
    el.focus();
  }
}


// -----------------------------------------------------------------
// 3. 监听器 (右键菜单)
// -----------------------------------------------------------------

/**
 * 辅助函数：从存储中读取 "激活列表" *及其设置* 并刷新右键菜单
 */
function refreshMenusFromStorage() {
  chrome.storage.local.get(["allData"], (result) => {
    if (chrome.runtime.lastError) {
      console.error("无法读取存储:", chrome.runtime.lastError);
      createDynamicContextMenus([], 10);
      return;
    }

    if (result.allData && result.allData.activeListID && result.allData.savedLists[result.allData.activeListID]) {
      const activeList = result.allData.savedLists[result.allData.activeListID];
      const activePhrases = activeList.phrases;
      const menuCount = activeList.menuCount || 10;

      createDynamicContextMenus(activePhrases, menuCount);
    } else {
      createDynamicContextMenus([], 10);
    }
  });
}

// 1. 插件安装或浏览器启动时
chrome.runtime.onInstalled.addListener(() => {
  refreshMenusFromStorage();
});

chrome.runtime.onStartup.addListener(refreshMenusFromStorage);

// 2. 监听存储变化
chrome.storage.local.onChanged.addListener((changes) => {
  if (changes.allData) {
    console.log("检测到 'allData' 变化，正在更新右键菜单...");
    refreshMenusFromStorage();
  }
});

// 3. 监听 (右键) 菜单点击事件
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId && info.menuItemId.startsWith("insert-phrase-")) {

    // 使用新的安全检查
    if (isProtectedUrl(tab.url)) {
      console.warn("无法在受保护的页面上注入脚本:", tab.url);
      return;
    }

    const index = parseInt(info.menuItemId.split('-')[2], 10);

    chrome.storage.local.get(["allData"], (result) => {
      if (result.allData && result.allData.activeListID && result.allData.savedLists) {
        const activeList = result.allData.savedLists[result.allData.activeListID];

        if (activeList && activeList.phrases && activeList.phrases[index]) {
          const textToInsert = activeList.phrases[index].value;

          chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: insertTextAtCursor,
            args: [textToInsert]
          });
        }
      }
    });
  }
});

// -----------------------------------------------------------------
// 4. 统一的消息监听器 (整合了注入和截图)
// -----------------------------------------------------------------
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  // 分支 1：文本注入 (你原有的代码)
  if (request.type === "injectText" && request.text) {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const activeTab = tabs[0];
      if (activeTab && activeTab.id) {
        if (isProtectedUrl(activeTab.url)) {
          sendResponse({ success: false, error: "Protected page" });
          return;
        }
        chrome.scripting.executeScript({
          target: { tabId: activeTab.id },
          func: insertTextAtCursor,
          args: [request.text]
        });
        sendResponse({ success: true });
      }
      else if (request.type === "captureAndDownload") {
        chrome.tabs.captureVisibleTab(null, { format: "png" }, (dataUrl) => {
          if (chrome.runtime.lastError) return;

          let safeName = request.fileName ? String(request.fileName) : "screenshot";
          safeName = safeName.replace(/[\\/:*?"<>|]/g, "_").trim();

          chrome.downloads.download({
            url: dataUrl,
            filename: `${safeName}.png`,
            saveAs: false
          });
        });
        return true;
      }
    });
    return true;
  }

  // 分支 2：截图下载 (补全的代码)
  else if (request.type === "captureAndDownload") {
    chrome.tabs.captureVisibleTab(null, { format: "png" }, (dataUrl) => {
      if (chrome.runtime.lastError) return;

      // 清理文件名非法字符
      let safeName = request.fileName ? String(request.fileName) : "screenshot";
      safeName = safeName.replace(/[\\/:*?"<>|]/g, "_").trim();

      chrome.downloads.download({
        url: dataUrl,
        filename: `${safeName}.png`,
        saveAs: false
      });
    });
    return true;
  }
});